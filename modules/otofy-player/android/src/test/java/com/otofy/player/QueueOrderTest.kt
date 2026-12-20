package com.otofy.player

import org.junit.Assert.*
import org.junit.Test

class QueueOrderTest {
    @Test fun shuffleKeepsCurrentAndManualNext() {
        val order = QueueOrder()
        order.original = listOf(1,2,3,4,5,6)
        order.pending = listOf(5,6)
        val keys = listOf(1,2,5,6,3,4)
        assertEquals(4, order.insert(keys, 1, true))
        assertEquals(4, order.insert(keys, 2, true))
        val mixed = order.reorder(keys, 1)
        assertEquals(keys.take(4), mixed.take(4))
        assertEquals(keys.sorted(), mixed.sorted())
        assertEquals(keys, order.reorder(mixed, 1))
    }
}
