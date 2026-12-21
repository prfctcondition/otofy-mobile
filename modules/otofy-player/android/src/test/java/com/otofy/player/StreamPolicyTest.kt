package com.otofy.player

import org.junit.Assert.*
import org.junit.Test

class StreamPolicyTest {
    @Test fun neverPlayPreviewsAndPreferProgressiveThenAac() {
        val progressive = StreamPolicy.priority("progressive",false,false)
        val aac = StreamPolicy.priority("hls",true,false)
        assertTrue(progressive > aac)
        assertTrue(aac > StreamPolicy.priority("hls",false,false))
        assertEquals(-1, StreamPolicy.priority("progressive",true,true))
        assertEquals(-1, StreamPolicy.priority("unknown",true,false))
    }

    @Test fun oneRetryOnlyAndBackOffRateLimits() {
        for (code in listOf(401,403,410,429)) {
            assertEquals(if (code == 429) 5000L else 0L, StreamPolicy.retryDelay(code,false,false))
            assertNull(StreamPolicy.retryDelay(code,false,true))
        }
        assertNull(StreamPolicy.retryDelay(404,false,false))
        assertEquals(0L, StreamPolicy.retryDelay(null,true,false))
        assertNull(StreamPolicy.retryDelay(null,true,true))
    }
}
