package com.otofy.player

import org.junit.Assert.*
import org.junit.Test

class CachePlanTest {
    @Test fun requiresEveryPartIncludingRoot() {
        assertTrue(CachePlan.complete(0) { it == 0 })
        assertFalse(CachePlan.complete(2) { it != 1 })
        assertFalse(CachePlan.complete(1) { it != 0 })
        assertFalse(CachePlan.complete(5000) { true })
    }

    private val url = "https://a.sndcdn.com/song/index.m3u8?secret=1"
    private val list = "#EXTM3U\n#EXT-X-MAP:URI=\"init?secret=2\"\n#EXTINF:5,\npart?secret=3\n#EXT-X-ENDLIST"

    @Test fun tokensStayInMemoryAndRotatingThemKeepsTheCache() {
        val plan = CachePlan.playlist(url,list)!!
        assertEquals(2,plan.parts.size)
        assertTrue(plan.parts[1].endsWith("part?secret=3"))
        assertFalse(plan.body.contains("secret"))
        assertEquals(plan.variant,CachePlan.playlist(url,list.replace("secret","token"))!!.variant)
        assertNotEquals(plan.variant,CachePlan.playlist(url,list.replace("part","other"))!!.variant)
    }

    @Test fun leaveUnsupportedPlaylistsToMedia3() {
        assertNull(CachePlan.playlist(url,list.replace("part","https://example.com/song")))
        assertNull(CachePlan.playlist(url,list.substringBefore("#EXT-X-ENDLIST")))
        assertNull(CachePlan.playlist(url,list.replace("#EXTINF:5,","#EXT-X-KEY:METHOD=AES-128")))
    }
}
