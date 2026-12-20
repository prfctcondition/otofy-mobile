package com.otofy.player

import org.junit.Assert.assertEquals
import org.junit.Test

class DemoQueueTest {
    @Test fun restoreByStableId() {
        assertEquals(1, DemoQueue.resumeIndex("dusk"))
        assertEquals(0, DemoQueue.resumeIndex(null))
        assertEquals(0, DemoQueue.resumeIndex("removed"))
    }

    @Test fun clampInvalidCheckpoints() {
        assertEquals(0L, DemoQueue.resumePosition(-1))
        assertEquals(8000L, DemoQueue.resumePosition(8000))
        assertEquals(15999L, DemoQueue.resumePosition(32000))
    }
}
