package com.denberg28.droneplay

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.net.Socket
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference

class MspBridgeServerTest {

    @Test
    fun computesRfc6455WebSocketAcceptCorrectly() {
        // RFC 6455 Section 1.3 canonical test vector
        val accept = MspBridgeServer.computeWebSocketAccept("dGhlIHNhbXBsZSBub25jZQ==")
        assertEquals("s3pPLMBiTxaQ9kYGzzhZRbK+xOo=", accept)
    }

    @Test
    fun relaysRawTcpMspBytesBidirectionally() {
        val received = AtomicReference<ByteArray>()
        val latch = CountDownLatch(1)
        lateinit var server: MspBridgeServer
        server = MspBridgeServer(
            listenPort = 0,
            onBytesFromClient = { bytes ->
                received.set(bytes)
                // Echo MSP_API_VERSION response back to client
                server.sendToClient(byteArrayOf(0x24, 0x4D, 0x3E, 0x03, 0x01, 0x00, 0x01, 0x2E, 0x2D))
                latch.countDown()
            },
            onStatusChanged = {}
        )

        try {
            val status = server.start(allowLanAccess = false)
            assertTrue(status.contains("\"running\":true"))

            Socket("127.0.0.1", server.boundPort).use { sock ->
                sock.soTimeout = 2000
                val mspReq = byteArrayOf(0x24, 0x4D, 0x3C, 0x00, 0x01, 0x01)
                sock.getOutputStream().write(mspReq)
                sock.getOutputStream().flush()

                assertTrue(latch.await(2, TimeUnit.SECONDS))
                assertArrayEquals(mspReq, received.get())

                val reply = ByteArray(9)
                val read = sock.getInputStream().read(reply)
                assertEquals(9, read)
                assertEquals(0x3E.toByte(), reply[2])
            }
        } finally {
            server.stop()
        }
    }

    @Test
    fun upgradesWebSocketAndRelaysMaskedBinaryMspFrames() {
        val received = AtomicReference<ByteArray>()
        val latch = CountDownLatch(1)
        lateinit var server: MspBridgeServer
        server = MspBridgeServer(
            listenPort = 0,
            onBytesFromClient = { bytes ->
                received.set(bytes)
                server.sendToClient(byteArrayOf(0x24, 0x4D, 0x3E, 0x00, 0x01, 0x01))
                latch.countDown()
            },
            onStatusChanged = {}
        )

        try {
            server.start(allowLanAccess = false)
            Socket("127.0.0.1", server.boundPort).use { sock ->
                sock.soTimeout = 2000
                val out = sock.getOutputStream()
                val inp = sock.getInputStream()

                val upgradeReq =
                    "GET /serial HTTP/1.1\r\n" +
                        "Host: 127.0.0.1\r\n" +
                        "Upgrade: websocket\r\n" +
                        "Connection: Upgrade\r\n" +
                        "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n" +
                        "Sec-WebSocket-Version: 13\r\n\r\n"
                out.write(upgradeReq.toByteArray(Charsets.US_ASCII))
                out.flush()

                val headerBuf = ByteArray(256)
                val headerRead = inp.read(headerBuf)
                val headerStr = String(headerBuf, 0, headerRead, Charsets.US_ASCII)
                assertTrue(headerStr.contains("101 Switching Protocols"))
                assertTrue(headerStr.contains("s3pPLMBiTxaQ9kYGzzhZRbK+xOo="))

                // Send masked RFC 6455 binary frame carrying MSP_API_VERSION request ($M<\0\1\1)
                val payload = byteArrayOf(0x24, 0x4D, 0x3C, 0x00, 0x01, 0x01)
                val mask = byteArrayOf(0x11, 0x22, 0x33, 0x44)
                val frame = ByteArray(2 + 4 + payload.size)
                frame[0] = 0x82.toByte() // FIN + Binary
                frame[1] = (0x80 or payload.size).toByte() // Masked + len
                System.arraycopy(mask, 0, frame, 2, 4)
                for (i in payload.indices) {
                    frame[6 + i] = (payload[i].toInt() xor mask[i % 4].toInt()).toByte()
                }
                out.write(frame)
                out.flush()

                assertTrue(latch.await(2, TimeUnit.SECONDS))
                assertArrayEquals(payload, received.get())

                // Read unmasked binary frame response from server
                val respFrame = ByteArray(8)
                val respRead = inp.read(respFrame)
                assertEquals(8, respRead)
                assertEquals(0x82.toByte(), respFrame[0])
                assertEquals(6.toByte(), respFrame[1])
                assertEquals(0x3E.toByte(), respFrame[4])
            }
        } finally {
            server.stop()
        }
    }
}
