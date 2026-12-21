package com.otofy.player

import org.junit.Assert.*
import org.junit.Test
import java.net.UnknownHostException
import java.net.SocketTimeoutException
import javax.net.ssl.SSLException

class PlaybackReportTest {
    @Test fun sanitizesNestedFailures() {
        val secret = "https://private.example/song?token=secret"
        assertEquals("YT_PROBE DNS", playbackCause(StreamFailure(FailureStage.YT_PROBE, UnknownHostException(secret))))
        assertEquals("SC_RESOLVE TIMEOUT", playbackCause(StreamFailure(FailureStage.SC_RESOLVE, SocketTimeoutException(secret))))
        assertEquals("TLS", playbackCause(SSLException(secret)))
        assertEquals("YT_PLAYER", playbackCause(StreamFailure(FailureStage.YT_PLAYER, status = secret)))
        assertEquals("YT", playbackSource("YT:private"))
        assertEquals("FILE", playbackSource(secret))
    }

    @Test fun preservesProviderStatus() {
        val error = StreamFailure(FailureStage.YT_RESOLVE, StreamFailure(FailureStage.YT_PROBE, CatalogHttp(403)))
        assertEquals(403, error.catalogStatus())
        assertEquals("YT_PROBE HTTP", playbackCause(error))
        assertEquals("YT_PLAYER LOGIN_REQUIRED", playbackCause(StreamFailure(FailureStage.YT_PLAYER, status = "LOGIN_REQUIRED")))
    }
}
