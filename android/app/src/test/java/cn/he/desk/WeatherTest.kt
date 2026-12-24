package cn.he.desk

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import java.io.IOException
import java.time.Instant

class WeatherTest {
    private val now = Instant.parse("2026-12-24T09:15:00Z").toEpochMilli()
    private val date = "2026-12-24"
    private val family = """{"city":"北京","date":"2026-12-24","fetchedAt":"2026-12-24T09:10:00Z",
      "hours":[{"time":"00:00","temp":1},{"time":"17:00","temp":0,"code":71,"rainChance":65}]}"""
    private val qq = """{"data":{"observe":{"degree":"7","update_time":"202612241710","weather":"阴"},
      "forecast_1h":{"1":{"degree":"6","update_time":"20261224170000","weather":"小雨"},
      "2":{"degree":"8","update_time":"20261225170000","weather":"多云"}},
      "forecast_24h":{"1":{"time":"2026-12-24","min_degree":"4","max_degree":"8"}}}}"""

    @Test fun familyPreferredAndCacheExpiryUsesFetchedTime() {
        val data = loadWeather(weatherCity(" 北京市 "), date, now, { path ->
            assertTrue(path.startsWith("/api/weather/hourly?city="))
            family
        }) { error("不应直连") }
        assertEquals("有雪", data.current(now)?.sky)
        assertEquals(0.0, data.current(now)?.temp)
        assertEquals(65, data.current(now)?.rain)
        assertTrue(data.fresh(data.at + weatherTTL - 1))
        assertFalse(data.fresh(data.at + weatherTTL))
        assertFalse(data.usable(data.at + 6 * 3600_000 + 1))
        assertNull(data.current(now + 3600_000))
        assertNull(data.current(now + 86400_000))
        assertEquals(data, weatherDay(JSONObject(data.encode()), "北京", date))
        assertThrows(IllegalArgumentException::class.java) { weatherDay(JSONObject(family), "杭州", date) }
        assertThrows(IllegalArgumentException::class.java) { weatherDay(JSONObject(family), "北京", "2026-12-25") }
    }

    @Test fun districtResolutionAndRealtimeObservationWithoutFamily() {
        val requests = mutableListOf<String>()
        val data = loadWeather("浙江省杭州市余杭区", date, now, null) { url ->
            requests += url
            if ("city/like" in url) JSONObject("""{"data":{"101210106":"浙江, 杭州, 余杭"}}""") else JSONObject(qq)
        }
        assertEquals(2, requests.size)
        assertTrue(requests.last().endsWith("county=%E4%BD%99%E6%9D%AD"))
        assertEquals("腾讯天气", data.provider)
        assertEquals("阴", data.current(now)?.sky)
        assertNull(data.current(now)?.rain)
        assertEquals("小雨", data.hours.single().sky)
        assertEquals(4.0, data.low, 0.001)
        assertEquals(data, weatherDay(JSONObject(data.encode()), data.city, date))
    }

    @Test fun ambiguousDistrictNeedsCityQualifier() {
        val matches = JSONObject("""{"1":"北京, 北京, 朝阳","2":"吉林, 长春, 朝阳","3":"辽宁, 朝阳"}""")
        assertThrows(IOException::class.java) { weatherPlace("朝阳区", matches) }
        assertEquals(WeatherPlace("北京", "北京", "朝阳"), weatherPlace("北京市朝阳区", matches))
        assertEquals(WeatherPlace("吉林", "长春", "朝阳"), weatherPlace("长春朝阳区", matches))
        assertNull(weatherPlace("天津朝阳区", matches))
    }

    @Test fun failedHouseholdAndTencentFallThroughToOpenMeteo() {
        val day = loadWeather("北京", date, now, { throw IOException() }) { url ->
            if ("wis.qq.com" in url) throw IOException()
            assertTrue(url.startsWith("https://api.open-meteo.com/v1/forecast?"))
            JSONObject("""{"utc_offset_seconds":28800,"hourly_units":{"temperature_2m":"°C"},
                "hourly":{"time":["2026-12-24T17:00"],"temperature_2m":[-4.3],"weather_code":[null],"precipitation_probability":[null]}}""")
        }
        assertEquals("Open-Meteo", day.provider)
        assertEquals("天气未提供", day.current(now)?.sky)
        assertEquals("降水未知", day.current(now)?.precipitation)
        assertEquals(-4.3, day.current(now)?.temp)
    }

    @Test fun staleOrWrongForecastNeverMasksFreshFallback() {
        for (raw in listOf(family.replace("北京", "上海"), family.replace("09:10", "07:10"), family.replace("17:00", "10:00"))) {
            assertEquals("腾讯天气", loadWeather("北京", date, now, { raw }) { JSONObject(qq) }.provider)
        }
        val cache = loadWeather("北京", date, now, { family.replace("09:10", "07:10") }) { throw IOException() }
        assertFalse(cache.fresh(now))
        assertThrows(IOException::class.java) { loadWeather("北京", date, now, null) { throw IOException() } }
    }

    @Test fun matchingRespectsChildCareRainAndLayerPreferences() {
        fun piece(name: String, category: String) = JSONObject().put("id", name).put("name", name).put("category", category)
            .put("fit", "合身").put("care", "可穿").put("weight", "薄")
        val wardrobe = listOf(piece("连衣", "连体衣"), piece("雨衣", "外套").put("weight", "厚"),
            piece("薄外套", "外套"), piece("雨鞋", "鞋袜").put("care", "待洗"), piece("上衣", "上装"),
            piece("长裤", "下装").put("assignedChildId", "other"))
        val settings = JSONObject().put("childId", "a").put("layerFeeling", "偏冷")
        val advice = weatherAdvice(wardrobe, settings, 26.0, true)
        assertEquals("适中", advice.target)
        assertEquals(listOf("连衣", "雨衣"), advice.pieces().map { it.libId })
        assertEquals(setOf("鞋袜"), advice.missing)
        assertEquals(listOf("连衣"), weatherAdvice(wardrobe, settings, 7.0, true, false).pieces().map { it.libId })
        assertTrue(weatherAdvice(wardrobe, settings, 19.0, false, minutes = 120).layer)
    }
}
