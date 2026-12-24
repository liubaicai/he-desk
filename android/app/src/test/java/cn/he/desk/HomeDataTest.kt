package cn.he.desk

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class HomeDataTest {
    private fun garment(category:String) = JSONObject().put("id",category).put("category",category)
        .put("care","可穿").put("fit","合身")

    @Test fun everydayLookSkipsWashAndUnneededLayers() {
        val rows=listOf("帽子","上装","外套","鞋袜","连体衣","下装").map(::garment)
        assertEquals(listOf("上装","下装","鞋袜"),homePicks(rows).map { it.libId })
        rows.last().put("care","待洗")
        assertEquals(listOf("连体衣","鞋袜"),homePicks(rows).map { it.libId })
        assertTrue(homePicks(listOf(garment("上装").put("archived",true))).isEmpty())
    }

    @Test fun physicalBookMustBeAvailableAndBelongToCurrentReadingHistory() {
        val books=listOf("first","second","away","set").map {JSONObject().put("id",it)}
        books[2].put("inventoryStatus","借出")
        books[3].put("format","set")
        fun log(book:String,day:String,child:String="home") = JSONObject().put("bookId",book).put("id",book+day+child)
            .put("date","2026-12-$day").put("childId",child)
        val logs=listOf(log("first","21"), log("second","22"),log("second","20"),log("second","20"),log("set","23"),
            log("away","23"),log("first","24","other"),log("first","25"),log("first","23").put("source","图书馆"))
        val (book, count) = tonightBook(books,logs,"home","2026-12-24")
        assertEquals("second",book?.libId)
        assertEquals(2,count)
        assertNull(tonightBook(books.drop(2),logs,"home","2026-12-24").first)
    }
}
