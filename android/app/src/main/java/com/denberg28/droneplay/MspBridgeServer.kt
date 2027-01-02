package com.denberg28.droneplay

import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.io.OutputStream
import java.io.PushbackInputStream
import java.net.Inet4Address
import java.net.InetAddress
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.security.MessageDigest
import java.util.Base64
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicReference

/* Android — Local Loopback/LAN MSP WebSocket + Raw TCP Serial Bridge
   Auto-detects RFC 6455 WebSocket connections (from Chrome app.betaflight.com at
   ws://<ip>:5761/serial) AND raw TCP MSP serial connections (from Betaflight Desktop/Mobile
   apps at tcp://<ip>:5761) on a single local port. Zero outbound internet traffic. */
class MspBridgeServer(
    private val listenPort: Int = DEFAULT_PORT,
    private val onBytesFromClient: (ByteArray) -> Unit,
    private val onStatusChanged: (String) -> Unit
) {
    companion object {
        const val DEFAULT_PORT = 5761
        private const val WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"

        fun computeWebSocketAccept(secWebSocketKey: String): String {
            val sha1 = MessageDigest.getInstance("SHA-1")
            val digest = sha1.digest((secWebSocketKey.trim() + WS_GUID).toByteArray(Charsets.US_ASCII))
            return Base64.getEncoder().encodeToString(digest)
        }

        fun encodeWebSocketFrame(opcode: Int, payload: ByteArray): ByteArray {
            val out = ByteArrayOutputStream(payload.size + 10)
            out.write(0x80 or (opcode and 0x0F)) // FIN = 1
            val len = payload.size
            when {
                len < 126 -> out.write(len)
                len <= 0xFFFF -> {
                    out.write(126)
                    out.write((len shr 8) and 0xFF)
                    out.write(len and 0xFF)
                }
                else -> {
                    out.write(127)
                    for (shift in 56 downTo 0 step 8) {
                        out.write(((len.toLong() ushr shift) and 0xFFL).toInt())
                    }
                }
            }
            out.write(payload)
            return out.toByteArray()
        }

        fun resolveLocalLanIp(): String {
            return try {
                val interfaces = NetworkInterface.getNetworkInterfaces()?.toList().orEmpty()
                for (ni in interfaces) {
                    if (!ni.isUp || ni.isLoopback) continue
                    for (addr in ni.inetAddresses.toList()) {
                        if (addr is Inet4Address && !addr.isLoopbackAddress && addr.isSiteLocalAddress) {
                            return addr.hostAddress ?: "127.0.0.1"
                        }
                    }
                }
                "127.0.0.1"
            } catch (_: Exception) {
                "127.0.0.1"
            }
        }
    }

    private data class ActiveClient(
        val socket: Socket,
        val output: OutputStream,
        val protocol: String,
        val remoteAddress: String
    )

    private val running = AtomicBoolean(false)
    private val activeClient = AtomicReference<ActiveClient?>(null)
    private val writeLock = Any()

    @Volatile
    private var allowLan: Boolean = false

    @Volatile
    private var serverSocket: ServerSocket? = null

    @Volatile
    private var acceptThread: Thread? = null

    val boundPort: Int
        get() = serverSocket?.localPort ?: listenPort

    fun start(allowLanAccess: Boolean): String {
        if (running.get() && allowLan == allowLanAccess) {
            return statusJson()
        }
        stop()
        allowLan = allowLanAccess
        return try {
            val bindAddr = if (allowLanAccess) {
                InetAddress.getByName("0.0.0.0")
            } else {
                InetAddress.getByName("127.0.0.1")
            }
            val ss = ServerSocket(listenPort, 4, bindAddr)
            serverSocket = ss
            running.set(true)
            acceptThread = Thread({ acceptLoop(ss) }, "DroneBuild-MSP-Accept").apply {
                isDaemon = true
                start()
            }
            val json = statusJson()
            onStatusChanged(json)
            json
        } catch (_: Exception) {
            running.set(false)
            val json = statusJson()
            onStatusChanged(json)
            json
        }
    }

    fun stop(): String {
        running.set(false)
        closeActiveClient()
        try {
            serverSocket?.close()
        } catch (_: Exception) {
            // Ignore
        }
        serverSocket = null
        val json = statusJson()
        onStatusChanged(json)
        return json
    }

    fun sendToClient(bytes: ByteArray) {
        if (bytes.isEmpty()) return
        val client = activeClient.get() ?: return
        synchronized(writeLock) {
            try {
                if (client.protocol == "websocket") {
                    client.output.write(encodeWebSocketFrame(0x2, bytes))
                } else {
                    client.output.write(bytes)
                }
                client.output.flush()
            } catch (_: Exception) {
                closeClientIfMatch(client)
            }
        }
    }

    fun statusJson(): String {
        val hostIp = if (allowLan) resolveLocalLanIp() else "127.0.0.1"
        val port = boundPort
        val client = activeClient.get()
        val wsUrl = "ws://$hostIp:$port/serial"
        val tcpUrl = "tcp://$hostIp:$port"
        val clientConnected = client != null && !client.socket.isClosed
        val clientProto = if (clientConnected) client!!.protocol else "none"
        val clientAddr = if (clientConnected) client!!.remoteAddress else ""
        return """{"running":${running.get()},"allowLan":$allowLan,"port":$port,"hostIp":"$hostIp","wsUrl":"$wsUrl","tcpUrl":"$tcpUrl","clientConnected":$clientConnected,"clientProtocol":"$clientProto","clientAddress":"$clientAddr"}"""
    }

    private fun acceptLoop(ss: ServerSocket) {
        while (running.get() && !ss.isClosed) {
            try {
                val socket = ss.accept()
                socket.tcpNoDelay = true
                Thread({ handleClient(socket) }, "DroneBuild-MSP-Client").apply {
                    isDaemon = true
                    start()
                }
            } catch (_: Exception) {
                if (!running.get()) break
            }
        }
    }

    private fun handleClient(socket: Socket) {
        var registered: ActiveClient? = null
        try {
            val rawIn = PushbackInputStream(BufferedInputStream(socket.getInputStream()), 8)
            val rawOut = socket.getOutputStream()
            val remote = socket.inetAddress?.hostAddress ?: "127.0.0.1"

            val probe = ByteArray(4)
            val probeLen = readUpTo(rawIn, probe)
            if (probeLen <= 0) {
                socket.close()
                return
            }
            rawIn.unread(probe, 0, probeLen)

            val isHttpUpgrade = probeLen >= 4 &&
                probe[0] == 'G'.code.toByte() &&
                probe[1] == 'E'.code.toByte() &&
                probe[2] == 'T'.code.toByte() &&
                probe[3] == ' '.code.toByte()

            if (isHttpUpgrade) {
                val headers = readHttpHeaders(rawIn)
                val wsKey = headers["sec-websocket-key"]
                if (wsKey == null) {
                    val html = "HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nConnection: close\r\n\r\nDrone Build MSP Bridge Active (use ws://.../serial)\r\n"
                    rawOut.write(html.toByteArray(Charsets.US_ASCII))
                    rawOut.flush()
                    socket.close()
                    return
                }
                val accept = computeWebSocketAccept(wsKey)
                val handshake = buildString {
                    append("HTTP/1.1 101 Switching Protocols\r\n")
                    append("Upgrade: websocket\r\n")
                    append("Connection: Upgrade\r\n")
                    append("Sec-WebSocket-Accept: ").append(accept).append("\r\n\r\n")
                }
                rawOut.write(handshake.toByteArray(Charsets.US_ASCII))
                rawOut.flush()

                registered = ActiveClient(socket, rawOut, "websocket", remote)
                replaceActiveClient(registered)
                runWebSocketReadLoop(rawIn, registered)
            } else {
                registered = ActiveClient(socket, rawOut, "tcp", remote)
                replaceActiveClient(registered)
                runRawTcpReadLoop(rawIn)
            }
        } catch (_: Exception) {
            // Normal disconnect or shutdown
        } finally {
            if (registered != null) {
                closeClientIfMatch(registered)
            } else {
                try {
                    socket.close()
                } catch (_: Exception) {
                    // Ignore
                }
            }
        }
    }

    private fun replaceActiveClient(next: ActiveClient) {
        val prev = activeClient.getAndSet(next)
        if (prev != null && prev !== next) {
            try {
                prev.socket.close()
            } catch (_: Exception) {
                // Ignore
            }
        }
        onStatusChanged(statusJson())
    }

    private fun closeActiveClient() {
        val prev = activeClient.getAndSet(null)
        if (prev != null) {
            try {
                prev.socket.close()
            } catch (_: Exception) {
                // Ignore
            }
        }
    }

    private fun closeClientIfMatch(client: ActiveClient) {
        if (activeClient.compareAndSet(client, null)) {
            onStatusChanged(statusJson())
        }
        try {
            client.socket.close()
        } catch (_: Exception) {
            // Ignore
        }
    }

    private fun runRawTcpReadLoop(input: InputStream) {
        val buf = ByteArray(1024)
        while (running.get()) {
            val n = input.read(buf)
            if (n <= 0) break
            onBytesFromClient(buf.copyOf(n))
        }
    }

    private fun runWebSocketReadLoop(input: InputStream, client: ActiveClient) {
        while (running.get()) {
            val b0 = input.read()
            if (b0 < 0) break
            val b1 = input.read()
            if (b1 < 0) break

            val opcode = b0 and 0x0F
            val masked = (b1 and 0x80) != 0
            var payloadLen = (b1 and 0x7F).toLong()
            if (payloadLen == 126L) {
                val hi = input.read()
                val lo = input.read()
                if (hi < 0 || lo < 0) break
                payloadLen = ((hi shl 8) or lo).toLong()
            } else if (payloadLen == 127L) {
                var len64 = 0L
                for (i in 0 until 8) {
                    val b = input.read()
                    if (b < 0) return
                    len64 = (len64 shl 8) or (b.toLong() and 0xFFL)
                }
                payloadLen = len64
            }

            if (payloadLen < 0 || payloadLen > 65536) break
            val maskKey = ByteArray(4)
            if (masked && !readFully(input, maskKey)) break

            val payload = ByteArray(payloadLen.toInt())
            if (payload.isNotEmpty() && !readFully(input, payload)) break
            if (masked) {
                for (i in payload.indices) {
                    payload[i] = (payload[i].toInt() xor maskKey[i % 4].toInt()).toByte()
                }
            }

            when (opcode) {
                0x8 -> {
                    // Close frame
                    synchronized(writeLock) {
                        try {
                            client.output.write(encodeWebSocketFrame(0x8, ByteArray(0)))
                            client.output.flush()
                        } catch (_: Exception) {
                            // Ignore
                        }
                    }
                    break
                }
                0x9 -> {
                    // Ping -> Pong
                    synchronized(writeLock) {
                        try {
                            client.output.write(encodeWebSocketFrame(0xA, payload))
                            client.output.flush()
                        } catch (_: Exception) {
                            // Ignore
                        }
                    }
                }
                0x1, 0x2, 0x0 -> {
                    if (payload.isNotEmpty()) {
                        onBytesFromClient(payload)
                    }
                }
            }
        }
    }

    private fun readHttpHeaders(input: InputStream): Map<String, String> {
        val raw = ByteArrayOutputStream()
        var state = 0
        while (raw.size() < 8192) {
            val b = input.read()
            if (b < 0) break
            raw.write(b)
            state = when {
                state == 0 && b == '\r'.code -> 1
                state == 1 && b == '\n'.code -> 2
                state == 2 && b == '\r'.code -> 3
                state == 3 && b == '\n'.code -> 4
                else -> 0
            }
            if (state == 4) break
        }
        val text = raw.toString(Charsets.US_ASCII.name())
        val map = mutableMapOf<String, String>()
        for (line in text.split("\r\n")) {
            val colon = line.indexOf(':')
            if (colon > 0) {
                val key = line.substring(0, colon).trim().lowercase()
                val value = line.substring(colon + 1).trim()
                map[key] = value
            }
        }
        return map
    }

    private fun readUpTo(input: InputStream, dest: ByteArray): Int {
        var total = 0
        while (total < dest.size) {
            val n = input.read(dest, total, dest.size - total)
            if (n <= 0) break
            total += n
            // Raw MSP requests are >= 6 bytes, HTTP GET >= 4 bytes; break once we have 4 bytes
            if (total >= 4) break
        }
        return total
    }

    private fun readFully(input: InputStream, dest: ByteArray): Boolean {
        var offset = 0
        while (offset < dest.size) {
            val n = input.read(dest, offset, dest.size - offset)
            if (n <= 0) return false
            offset += n
        }
        return true
    }
}
