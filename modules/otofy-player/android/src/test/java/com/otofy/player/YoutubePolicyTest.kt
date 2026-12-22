package com.otofy.player

import org.junit.Assert.*
import org.junit.Test

class YoutubePolicyTest {
    @Test fun crossCatalogRequiresExactCreditsAndDuration() {
        val original = Song("Свет","Группа",200000)
        assertTrue(original.sameRecording(Song("Группа - Свет","Группа",201000)))
        assertFalse(original.sameRecording(original.copy(durationMs=206000)))
        assertFalse(original.sameRecording(original.copy(title="Свет live")))
        assertFalse(original.sameRecording(original.copy(artist="Другая группа")))
        assertTrue(tryOtherCatalog(listOf(Denial.BOT),false))
        assertTrue(tryOtherCatalog(emptyList(),true))
        assertFalse(tryOtherCatalog(listOf(Denial.PRIVATE,Denial.BOT),true))
        assertFalse(tryOtherCatalog(listOf(Denial.AGE),true))
    }

    @Test fun distinguishesLoginAndChallenge() {
        assertEquals(Denial.BOT,denial("LOGIN_REQUIRED","Sign in to confirm you're not a bot"))
        assertEquals(Denial.LOGIN,denial("LOGIN_REQUIRED",""))
        assertEquals(Denial.REGION,denial("UNPLAYABLE","Not available in your country"))
        assertFalse(allowAlternative(emptyList()))
        for (blocked in listOf(Denial.AGE,Denial.PRIVATE,Denial.BOT))
            assertFalse(allowAlternative(listOf(Denial.LOGIN,blocked)))
        assertTrue(allowAlternative(listOf(Denial.UNAVAILABLE)))
    }

    @Test fun requiresKnownDurationAndSameRecording() {
        val song = Song("Свет в окне","Группа",200000)
        assertTrue(song.matches(Song("СВЕТ — в окне!","группа",210000)))
        assertFalse(song.matches(song.copy(durationMs=210001)))
        assertFalse(song.matches(song.copy(durationMs=1)))
        assertFalse(song.matches(song.copy(artist="Другой")))
        assertFalse(song.matches(song.copy(title="Свет в окне (кавер)")))
        assertFalse(song.matches(song.copy(title="Свет в окне LIVE")))
        assertFalse(song.matches(song.copy(title="Ветер в окне")))
    }

    @Test fun winnerAndCooldownExpire() {
        val health = ClientHealth()
        health.record(Profile.IOS,true,0)
        assertEquals(Profile.IOS,health.order(599999).first())
        assertEquals(Profile.VISIONOS,health.order(600000).first())
        health.record(Profile.VISIONOS,false,600000)
        health.record(Profile.VISIONOS,false,600001)
        assertEquals(Profile.VISIONOS,health.order(780000).last())
        assertEquals(Profile.VISIONOS,health.order(780001).first())
    }

    @Test fun traceDoesNotExposeRawMessages() {
        val cause = StreamFailure(FailureStage.YT_PLAYER,Exception("secret"),"LOGIN_REQUIRED",Denial.BOT)
        val error = ResolutionFailure(cause,"yt=IOS ms=50 reason=BOT",listOf(Denial.BOT))
        assertEquals("YT_PLAYER LOGIN_REQUIRED",playbackCause(error))
        assertEquals("\nyt=IOS ms=50 reason=BOT",resolverTrace(Exception("secret",error)))
        assertFalse(playbackCause(error).contains("secret"))
    }
}
