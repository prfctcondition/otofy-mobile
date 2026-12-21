package com.otofy.player

import org.junit.Assert.*
import org.junit.Test

class StreamCacheTest {
    @Test fun seekAndReplayReuseOnlyFreshAddresses() {
        var clock=0L
        var count=0
        val cache=StreamCache<Int> { clock }
        fun read(id:String) = cache.resolve(id) { ++count }
        assertEquals(1,read("YT:1"))
        assertEquals(1,read("YT:1"))
        assertEquals(2,read("SC:1"))
        cache.invalidate("YT:1")
        assertEquals(3,read("YT:1"))
        assertEquals(2,read("SC:1"))
        clock=90_000
        assertEquals(4,read("SC:1"))
        cache.invalidate()
        assertEquals(5,read("SC:1"))
    }

    @Test fun networkChangeWhileResolvingCannotRestoreExpiredUrl() {
        val cache=StreamCache<Int> { 0L }
        cache.resolve("a") { cache.invalidate(); 1 }
        assertEquals(2,cache.resolve("a") { 2 })
        repeat(8) { cache.resolve(it.toString()) { it } }
        assertEquals(3,cache.resolve("a") { 3 })
    }
}
