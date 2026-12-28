package cn.he.desk

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.SurfaceTexture
import android.os.Handler
import android.os.HandlerThread
import android.util.Log
import android.view.*
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import com.google.android.filament.Camera
import com.google.android.filament.Engine
import com.google.android.filament.EntityManager
import com.google.android.filament.IndirectLight
import com.google.android.filament.LightManager
import com.google.android.filament.Renderer
import com.google.android.filament.SwapChain
import com.google.android.filament.SwapChainFlags
import com.google.android.filament.Viewport
import com.google.android.filament.android.FilamentHelper
import com.google.android.filament.gltfio.*
import org.json.JSONObject
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.*

enum class StageAction(val label: String, val duration: Float) {
    WAVE("挥手", 4f),
    CHEER("欢呼", 2.4f),
    JUMP("跳一跳", 1.8f),
    SPIN("转圈圈", 2.0f),
    NOD("点头", 2.0f),
    BOW("鞠躬", 2.2f)
}

@Composable
fun BabyStage(clothes: List<JSONObject>, modifier: Modifier = Modifier, home: Boolean = false,
              action: StageAction? = null, actionRequest: Int = 0,
              angle: Int? = null, isolated: Boolean = false, onReady: ((Boolean) -> Unit)? = null, poseRequest: Int = 0,
              hairMenu: Boolean = home) {
    val session = LocalStageSession.current
    val reduce = LocalReduceMotion.current
    val choice = LocalStageHair.current
    var display by remember(home) { mutableStateOf(HairDisplay()) }
    var retry by remember(home) { mutableIntStateOf(0) }
    val revision by SyncStore.changes.collectAsState()
    var status by remember(home) { mutableStateOf(if (home) "正在加载 3D…" else "正在准备试穿…") }
    val notify by rememberUpdatedState(onReady)
    LaunchedEffect(status) { notify?.invoke(status.isEmpty()) }
    Box(modifier, contentAlignment = Alignment.Center) {
        key(home) {
            AndroidView(factory = { StageSurface(it, session, home, { display = it }) { text -> status = text } },
                modifier = Modifier.fillMaxSize(), onRelease = { it.close() },
                update = {
                    it.reduceMotion = reduce
                    it.outfit(clothes, revision, choice?.style ?: StageHair.SHORT, retry)
                    it.preview(angle, isolated, poseRequest)
                    it.perform(action, actionRequest)
                })
        }
        if (hairMenu && choice != null && !display.isolated) {
            HairMenu(choice, display) { retry++ }
        }
        if (status.isNotEmpty()) {
            if (home) Text(status, Modifier.align(Alignment.BottomCenter).padding(bottom = 12.dp)
                .background(Color(0xdcfff8ee), RoundedCornerShape(14.dp)).padding(horizontal = 9.dp, vertical = 4.dp),
                color = Color(0xff685039), fontSize = 12.sp, lineHeight = 16.sp)
            else Text(status, Modifier.align(Alignment.BottomCenter))
        }
    }
}

private val LocalStageSession = staticCompositionLocalOf<StageSession> { error("Missing stage session") }

@Composable internal fun WithStageSession(content: @Composable () -> Unit) {
    val session = remember { StageSession() }
    DisposableEffect(session) { onDispose { session.close() } }
    CompositionLocalProvider(LocalStageSession provides session, content = content)
}

// The scene belongs to the activity, not the tab's TextureView. Keep the GPU
// buffers and the skeleton together across window changes, including try-on.
private class StageSession {
    val worker = Handler(HandlerThread("Atelier").apply { start() }.looper)
    private var engine: Engine? = null
    private var stage: StageRenderer? = null
    private var owner: StageSurface? = null

    fun acquire(next: StageSurface, home: Boolean): StageRenderer {
        owner?.relinquish()
        owner = next
        val current = stage ?: run {
            Gltfio.init()
            val gpu = engine ?: Engine.create().also { engine = it }
            StageRenderer(next.context.applicationContext, gpu) { owner?.window }.also { stage = it }
        }
        current.resetCamera(home)
        return current
    }

    fun release(previous: StageSurface) {
        if (owner !== previous) return
        previous.relinquish()
        owner = null
    }

    fun close() {
        worker.post {
            owner?.relinquish()
            owner = null
            stage?.close()
            engine?.destroy()
            worker.looper.quitSafely()
        }
    }
}

private class StageWindow(val texture: SurfaceTexture, val width: Int, val height: Int)

private class StageSurface(context: Context, private val session: StageSession, private val home: Boolean,
    private val hairDisplay: (HairDisplay) -> Unit, private val status: (String) -> Unit) :
    TextureView(context), TextureView.SurfaceTextureListener {
    private val worker = session.worker
    @Volatile var window: StageWindow? = null
        private set
    private var renderer: StageRenderer? = null
    private var requested: List<String>? = null
    private var requestedHair = StageHair.SHORT
    private var hairRetry = 0
    private var revision = -1L
    @Volatile private var generation = 0
    @Volatile private var closed = false
    var reduceMotion = false
    private var dragging = false
    private var pose: Triple<Int?, Boolean, Int>? = null
    private var lastActionRequest = 0
    fun preview(angle: Int?, isolated: Boolean, poseRequest: Int) {
        if (angle == null && !isolated && pose == null) return
        val next = Triple(angle, isolated, poseRequest)
        if (pose == next) return
        pose = next
        worker.post { if (!closed) renderer?.preview(angle ?: 0, isolated) }
    }
    fun perform(action: StageAction?, request: Int) {
        if (action == null || request <= 0 || request == lastActionRequest) return
        lastActionRequest = request
        worker.post { if (!closed) renderer?.play(action) }
    }
    private val pinch = ScaleGestureDetector(context, object : ScaleGestureDetector.SimpleOnScaleGestureListener() {
        override fun onScale(detector: ScaleGestureDetector): Boolean {
            val factor = detector.scaleFactor.toDouble()
            worker.post { renderer?.zoom(factor) }
            return true
        }
    }).apply { isQuickScaleEnabled = false }
    private val gesture = GestureDetector(context, object : GestureDetector.SimpleOnGestureListener() {
        override fun onDown(e: MotionEvent) = true
        override fun onSingleTapConfirmed(e: MotionEvent): Boolean = performClick()
        override fun onDoubleTap(e: MotionEvent): Boolean {
            if (pose == null) worker.post {
                val stage = renderer ?: return@post
                stage.isolate()
                val display = stage.hairDisplay
                post { if (!closed) hairDisplay(display) }
            }
            return true
        }
        override fun onScroll(e1: MotionEvent?, e2: MotionEvent, distanceX: Float, distanceY: Float): Boolean {
            if (pinch.isInProgress || e2.pointerCount > 1) return true
            if (!dragging && abs(distanceX) < abs(distanceY)) return false
            dragging = true
            parent?.requestDisallowInterceptTouchEvent(true)
            // Web OrbitControls uses the canvas height for both axes.
            val dx = distanceX * Math.PI * 2 / max(1, if (home) height else width)
            val dy = distanceY * (if (home) Math.PI * 2 else 1.0) / max(1, height)
            worker.post { renderer?.rotate(dx, dy) }
            return true
        }
    }).apply {
        if (home) {
            setOnDoubleTapListener(null)
            setIsLongpressEnabled(false)
        }
    }
    init {
        isOpaque = false
        contentDescription = if (home) "拖动旋转试穿形象" else "试穿形象，拖动旋转，双指缩放，轻点挥手，双击切换单看衣物"
        surfaceTextureListener = this
        worker.post {
            if (closed) return@post
            try {
                renderer = session.acquire(this, home)
            } catch (error: Throwable) {
                Log.e("Atelier", "Filament initialization failed", error)
                post { if (!closed) status("此设备无法初始化三维显示") }
            }
        }
    }
    override fun onTouchEvent(event: MotionEvent): Boolean {
        if (event.actionMasked == MotionEvent.ACTION_DOWN) dragging = false
        if (!home) {
            if (event.pointerCount > 1) parent?.requestDisallowInterceptTouchEvent(true)
            pinch.onTouchEvent(event)
        }
        gesture.onTouchEvent(event)
        if (event.actionMasked == MotionEvent.ACTION_CANCEL || event.actionMasked == MotionEvent.ACTION_UP)
            parent?.requestDisallowInterceptTouchEvent(false)
        return true
    }
    override fun performClick(): Boolean {
        if (home) return super.performClick()
        super.performClick(); if (!reduceMotion) worker.post { renderer?.wave() }; return true
    }
    fun outfit(clothes: List<JSONObject>, revision: Long, style: StageHair, retry: Int) {
        val snapshot = clothes.map { it.toString() }
        if (closed || (snapshot == requested && this.revision == revision && requestedHair == style && hairRetry == retry)) return
        requestedHair = style; hairRetry = retry
        requested = snapshot; this.revision = revision
        val token = ++generation
        worker.post {
            if (closed || token != generation) return@post
            val stage = renderer ?: return@post
            val message = try {
                stage.dress(snapshot.map { JSONObject(it) }, style) { !closed && token == generation }
            } catch (error: Exception) {
                Log.e("Atelier", "Could not assemble outfit", error)
                "试穿资源加载失败"
            }
            val display = stage.hairDisplay
            post { if (!closed && token == generation) { status(message); hairDisplay(display) } }
        }
    }
    override fun onVisibilityAggregated(isVisible: Boolean) {
        super.onVisibilityAggregated(isVisible)
        if (!closed) worker.post { renderer?.visible(isVisible) }
    }
    override fun onSurfaceTextureAvailable(texture: SurfaceTexture, width: Int, height: Int) {
        if (closed) return
        val next = StageWindow(texture, width, height)
        window = next
        val shown = isShown && windowVisibility == VISIBLE
        worker.post {
            if (window !== next) return@post
            try {
                renderer?.attach(next, shown)
            } catch (error: RuntimeException) {
                renderer?.detach()
                Log.e("Atelier", "Cannot attach stage surface", error)
                post { if (window === next) status("三维显示暂不可用") }
            }
        }
    }
    override fun onSurfaceTextureSizeChanged(texture: SurfaceTexture, width: Int, height: Int) {
        if (window?.texture === texture) onSurfaceTextureAvailable(texture, width, height)
    }
    override fun onSurfaceTextureUpdated(texture: SurfaceTexture) = Unit
    override fun onSurfaceTextureDestroyed(texture: SurfaceTexture): Boolean {
        if (window?.texture === texture) window = null
        // Compose can release the view before or after this callback. In both
        // orders keep the texture until Filament has drained its native window.
        return !worker.post {
            try { renderer?.detach(texture) } finally { texture.release() }
        }
    }
    fun close() {
        if (closed) return
        closed = true
        window = null
        worker.post { session.release(this) }
    }
    fun relinquish() {
        renderer?.detach()
        renderer = null
    }
}

private class StageRenderer(private val context: Context, private val engine: Engine,
    private val currentWindow: () -> StageWindow?) : Choreographer.FrameCallback {
    private var home = false
    private var reducedMotion = false
    fun resetCamera(today: Boolean) {
        home = today
        reducedMotion = SyncStore(context).rows("settings").any { it.optString("id")=="home" && it.optString("motion")=="reduce" }
        yaw = Math.PI / 12
        pitch = 0.0
        scale = 1.0
        activeAction = null
        actionTime = -1f
        isolated = false
        showBase()
    }
    private val choreographer = Choreographer.getInstance()
    private val entities = EntityManager.get()
    private val scene = engine.createScene()
    private val view = engine.createView()
    private val camera = engine.createCamera(entities.create())
    private val renderer = engine.createRenderer()
    private val materials = UbershaderProvider(engine)
    private val loader = AssetLoader(engine, materials, entities)
    private val resources = ResourceLoader(engine, true)
    private val manifest by lazy { JSONObject(String(resourceBytes(context, STAGE_DIR+"manifest.json"), Charsets.UTF_8)) }
    private var window: StageWindow? = null
    private var surface: Surface? = null
    private var chain: SwapChain? = null
    private var active = false
    private var queued = false
    private var dirty = true
    private var aspect = 1.0
    private var yaw = Math.PI / 12
    private var pitch = 0.0
    private var scale = 1.0
    private var isolated = false
    private var base: FilamentAsset? = null
    private var hair: FilamentAsset? = null
    private var hairPath: String? = null
    private var hat = false
    private var hairFailed = false
    val hairDisplay get() = HairDisplay(hat, isolated, hairFailed)
    private lateinit var rig: Pair<List<String>, FloatArray>
    private var joints: Map<String, Int> = emptyMap()
    private var idle = -1
    private var wave = -1
    private var activeAction: StageAction? = null
    private var actionTime = -1f
    private var time = 0f
    private var lastFrame = 0L
    private val layers = mutableMapOf<StageItem, FilamentAsset>()
    private var hidden = emptySet<String>()
    // A constant environment lights every side, including the cuffs and collar.
    // One soft key supplies relief without nearby point lights entering the view.
    private val ambient = IndirectLight.Builder().irradiance(1, floatArrayOf(.96f,.93f,.90f)).intensity(27000f).build(engine)
    private val key = entities.create().also { entity ->
        LightManager.Builder(LightManager.Type.DIRECTIONAL).color(1f,.96f,.92f)
            .intensity(44000f).castShadows(false).build(engine,entity)
        scene.addEntity(entity)
    }
    init {
        camera.setExposure(16f, 1f/125f, 100f)
        view.scene = scene; view.camera = camera
        scene.indirectLight = ambient
        view.blendMode = com.google.android.filament.View.BlendMode.TRANSLUCENT
        renderer.clearOptions = Renderer.ClearOptions().apply {
            clear = true
            discard = false
            clearColor = floatArrayOf(0f,0f,0f,0f)
        }
    }
    fun attach(next: StageWindow, shown: Boolean) {
        if (next.width < 1 || next.height < 1 || next.texture.isReleased) {
            detach()
            return
        }
        if (window?.texture !== next.texture) {
            detach()
            val target = Surface(next.texture)
            if (!target.isValid) { target.release(); return }
            surface = target
            chain = engine.createSwapChain(target, SwapChainFlags.CONFIG_TRANSPARENT)
        } else {
            FilamentHelper.synchronizePendingFrames(engine)
        }
        window = next
        view.viewport = Viewport(0, 0, next.width, next.height)
        aspect = next.width.toDouble() / next.height
        project()
        visible(shown)
    }
    fun detach(texture: SurfaceTexture? = null) {
        if (texture != null && window?.texture !== texture) return
        visible(false)
        window = null
        lastFrame = 0L
        chain?.let { engine.destroySwapChain(it); engine.flushAndWait() }
        chain = null; surface?.release(); surface = null
    }
    fun visible(value: Boolean) {
        active = value
        if (value) request() else { choreographer.removeFrameCallback(this); queued = false }
    }
    private fun request() {
        dirty = true
        if (active && chain != null && !queued) { queued = true; choreographer.postFrameCallback(this) }
    }
    private fun project() {
        val half = if (home) .64 else max(.64,.35/aspect)/scale
        camera.setProjection(Camera.Projection.ORTHO,-half*aspect,half*aspect,-half,half,.03,30.0)
        val radius = 2.14*cos(pitch)
        camera.lookAt(radius*sin(yaw),.46+2.14*sin(pitch),radius*cos(yaw),0.0,.46,0.0,0.0,1.0,0.0)
        // Keep the key above and slightly left of the lens, continuously across ±π.
        val forward = cos(pitch) - .85*sin(pitch)
        val up = sin(pitch) + .85*cos(pitch)
        engine.lightManager.apply {
            setDirection(getInstance(key), (.32*cos(yaw)-forward*sin(yaw)).toFloat(),
                -up.toFloat(), (-.32*sin(yaw)-forward*cos(yaw)).toFloat())
        }
        request()
    }
    fun rotate(dx: Double,dy: Double) { yaw += dx; pitch = (pitch-dy).coerceIn(-.10,.25); project() }
    fun zoom(factor: Double) { scale = (scale*factor).coerceIn(.8,2.0); project() }
    fun wave() = play(StageAction.WAVE)
    fun play(action: StageAction) {
        if (isolated || !ValueAnimator.areAnimatorsEnabled()) return
        if (action == StageAction.WAVE && (wave < 0 || activeAction == action)) return
        activeAction = action
        actionTime = 0f
        request()
    }
    fun isolate() { isolated = !isolated && layers.isNotEmpty(); showBase() }
    fun preview(angle: Int, single: Boolean) {
        yaw = Math.toRadians(angle.toDouble())
        pitch = 0.0
        isolated = single && layers.isNotEmpty()
        showBase()
        project()
    }
    private fun showBase() {
        val asset = base ?: return
        val display = hairDisplay
        for (entity in asset.renderableEntities) {
            val name = asset.getName(entity)
            if (name in hidden || display.hide(name, hair != null)) scene.removeEntity(entity) else scene.addEntity(entity)
        }
        hair?.renderableEntities?.forEach { entity ->
            if (isolated) scene.removeEntity(entity) else scene.addEntity(entity)
        }
        request()
    }
    private fun load(data: ByteArray, single: Boolean = false): FilamentAsset {
        val source = ByteBuffer.allocateDirect(data.size).order(ByteOrder.LITTLE_ENDIAN).apply {
            put(data)
            flip()
        }
        val asset = requireNotNull(loader.createAsset(source))
        try {
            resources.loadResources(asset)
            require(asset.instance.skinCount == 1 && asset.instance.getJointCountAt(0) == manifest.getInt("jointCount"))
            if (single) require(asset.renderableEntities.size == 1)
            // Initialize every renderable in bind pose before any skin is
            // transferred to the avatar. Drain uploads before releasing the GLB.
            asset.instance.animator.resetBoneMatrices()
            engine.flushAndWait()
            asset.releaseSourceData()
            val manager = engine.renderableManager
            for (entity in asset.renderableEntities) manager.setCulling(manager.getInstance(entity), false)
            return asset
        } catch (error: Throwable) { loader.destroyAsset(asset); throw error }
    }
    private fun remove(asset: FilamentAsset) {
        for (entity in asset.renderableEntities) {
            scene.removeEntity(entity); base?.instance?.detachSkin(0,entity)
        }
        loader.destroyAsset(asset)
    }

    // Hair is optional. Only replace the built-in nodes once a compatible skin is attached.
    private fun changeHair(body: FilamentAsset, style: StageHair) {
        val path = style.model(hat)
        hairFailed = false
        if (path == hairPath) return
        hair?.let(::remove)
        hair = null
        hairPath = null
        if (path == null) return
        try {
            val data = resourceBytes(context, path)
            StageGarment(data).checkRig(rig)
            val asset = load(data, single = true)
            try {
                body.instance.attachSkin(0, asset.renderableEntities.single())
            } catch (error: Throwable) {
                loader.destroyAsset(asset)
                throw error
            }
            hair = asset
            hairPath = path
        } catch (error: Exception) {
            hairFailed = true
            Log.w("Atelier", "Using original hair instead of $path", error)
        }
    }

    fun dress(clothes: List<JSONObject>, style: StageHair, current: () -> Boolean): String {
        val body = base ?: load(resourceBytes(context, STAGE_DIR+manifest.getString("base")).also { data ->
            rig = StageGarment(data).rig()
            require(rig.first.size == manifest.getInt("jointCount"))
        }).also {
            base = it
            joints = buildMap { for (entity in it.entities) it.getName(entity)?.let { name -> put(name, entity) } }
            val animator = it.instance.animator
            for (i in 0 until animator.animationCount) when (animator.getAnimationName(i)) {
                "Idle" -> idle = i
                "Wave" -> wave = i
            }
        }
        val outfit = stageOutfit(manifest, clothes)
        val fresh = mutableMapOf<StageItem, FilamentAsset>()
        val missing = mutableSetOf<StageItem>()
        try {
            for (item in outfit) {
                if (item in layers && item !in fallback) continue
                if (!current()) return ""
                val raw = resourceBytes(context, STAGE_DIR+item.spec.getString("file"))
                val garment = StageGarment(raw)
                garment.checkRig(rig)
                val data = garment.build(context,item) { missing.add(item) }
                if (!current()) return ""
                fresh[item] = load(data)
            }
            if (!current()) return ""
            for (old in layers.keys.toList()) if (old !in outfit || old in fresh) remove(layers.remove(old)!!)
            for ((item,asset) in fresh) {
                // All bundled skins use the same 37 joint indices and inverse binds.
                // The body's animator drives all live garments through a single skin.
                for (entity in asset.renderableEntities) {
                    body.instance.attachSkin(0,entity); scene.addEntity(entity)
                }
                layers[item] = asset
            }
            fresh.clear()
            fallback = missing
            hidden = outfit.flatMap { it.spec.getJSONArray("hideBase").strings() }.toSet()
            hat = outfit.any { it.spec.optString("slot") == "headwear" }
            changeHair(body, style)
            if (outfit.isEmpty()) isolated = false
            body.instance.animator.updateBoneMatrices()
            showBase()
            return if (missing.isEmpty()) "" else "照片未缓存，暂用模板颜色"
        } finally {
            for (unused in fresh.values) if (unused !in layers.values) loader.destroyAsset(unused)
        }
    }
    private fun smoothstep(t: Float): Float {
        val u = t.coerceIn(0f, 1f)
        return u * u * (3f - 2f * u)
    }
    private fun envelope(p: Float, rise: Float = 0.2f, fall: Float = 0.2f): Float = when {
        p < rise -> smoothstep(p / rise)
        p > 1f - fall -> smoothstep((1f - p) / fall)
        else -> 1f
    }
    private fun rotateJoint(name: String, ax: Float, ay: Float, az: Float, deg: Float) {
        if (abs(deg) < 1e-4f) return
        val entity = joints[name] ?: return
        val tm = engine.transformManager
        val inst = tm.getInstance(entity)
        if (inst == 0) return
        val m = tm.getTransform(inst, FloatArray(16))
        val len = sqrt(ax * ax + ay * ay + az * az)
        if (len < 1e-6f) return
        val x = ax / len; val y = ay / len; val z = az / len
        val rad = Math.toRadians(deg.toDouble())
        val c = cos(rad).toFloat(); val s = sin(rad).toFloat(); val t = 1f - c
        val r00 = t * x * x + c;     val r01 = t * x * y - s * z; val r02 = t * x * z + s * y
        val r10 = t * x * y + s * z; val r11 = t * y * y + c;     val r12 = t * y * z - s * x
        val r20 = t * x * z - s * y; val r21 = t * y * z + s * x; val r22 = t * z * z + c
        val out = m.copyOf()
        for (row in 0..2) {
            val m0 = m[row]; val m1 = m[4 + row]; val m2 = m[8 + row]
            out[row]     = m0 * r00 + m1 * r10 + m2 * r20
            out[4 + row] = m0 * r01 + m1 * r11 + m2 * r21
            out[8 + row] = m0 * r02 + m1 * r12 + m2 * r22
        }
        tm.setTransform(inst, out)
    }
    private fun translateJoint(name: String, dx: Float, dy: Float, dz: Float) {
        if (abs(dx) < 1e-5f && abs(dy) < 1e-5f && abs(dz) < 1e-5f) return
        val entity = joints[name] ?: return
        val tm = engine.transformManager
        val inst = tm.getInstance(entity)
        if (inst == 0) return
        val m = tm.getTransform(inst, FloatArray(16))
        m[12] += dx; m[13] += dy; m[14] += dz
        tm.setTransform(inst, m)
    }
    private fun applyProcedural(action: StageAction, p: Float) {
        val pi = Math.PI.toFloat()
        when (action) {
            StageAction.WAVE -> Unit
            StageAction.CHEER -> {
                val e = envelope(p, 0.22f, 0.24f)
                val bounce = sin(p * 4f * pi).coerceAtLeast(0f) * e
                val swing = sin(p * 6f * pi)
                translateJoint("hips", 0f, 0.025f * bounce, 0f)
                rotateJoint("collar.L", 1f, 0f, 0f, 10f * e)
                rotateJoint("collar.R", 1f, 0f, 0f, 10f * e)
                rotateJoint("upper_arm.L", 0.2f, 0f, -0.98f, (55f + 8f * swing) * e)
                rotateJoint("upper_arm.R", 0.2f, 0f, 0.98f, (55f + 8f * swing) * e)
                rotateJoint("forearm.L", 0.56f, 0f, -0.83f, (55f + 16f * swing) * e)
                rotateJoint("forearm.R", 0.56f, 0f, 0.83f, (55f - 16f * swing) * e)
                rotateJoint("chest", 1f, 0f, 0f, -4f * e)
                rotateJoint("chest", 0f, 0f, 1f, 4f * sin(p * 4f * pi) * e)
                rotateJoint("head", 0f, 0f, 1f, 6f * sin(p * 4f * pi) * e)
            }
            StageAction.JUMP -> {
                val u = (p * 2f) % 1f
                when {
                    u < 0.22f -> {
                        val c = sin((u / 0.22f) * pi)
                        translateJoint("hips", 0f, -0.026f * c, 0f)
                        rotateJoint("thigh.L", -1f, 0f, 0f, 18f * c)
                        rotateJoint("thigh.R", -1f, 0f, 0f, 18f * c)
                        rotateJoint("shin.L", 1f, 0f, 0f, 34f * c)
                        rotateJoint("shin.R", 1f, 0f, 0f, 34f * c)
                        rotateJoint("chest", 1f, 0f, 0f, 6f * c)
                    }
                    u < 0.78f -> {
                        val a = sin(((u - 0.22f) / 0.56f) * pi)
                        translateJoint("hips", 0f, 0.085f * a, 0f)
                        rotateJoint("upper_arm.L", 0.2f, 0f, -0.98f, 42f * a)
                        rotateJoint("upper_arm.R", 0.2f, 0f, 0.98f, 42f * a)
                        rotateJoint("forearm.L", 0.56f, 0f, -0.83f, 35f * a)
                        rotateJoint("forearm.R", 0.56f, 0f, 0.83f, 35f * a)
                        rotateJoint("thigh.L", -1f, 0f, 0f, 10f * a)
                        rotateJoint("thigh.R", -1f, 0f, 0f, 10f * a)
                        rotateJoint("shin.L", 1f, 0f, 0f, 22f * a)
                        rotateJoint("shin.R", 1f, 0f, 0f, 22f * a)
                    }
                    else -> {
                        val c = sin(((u - 0.78f) / 0.22f) * pi) * 0.7f
                        translateJoint("hips", 0f, -0.02f * c, 0f)
                        rotateJoint("thigh.L", -1f, 0f, 0f, 12f * c)
                        rotateJoint("thigh.R", -1f, 0f, 0f, 12f * c)
                        rotateJoint("shin.L", 1f, 0f, 0f, 24f * c)
                        rotateJoint("shin.R", 1f, 0f, 0f, 24f * c)
                    }
                }
            }
            StageAction.SPIN -> {
                val e = envelope(p, 0.2f, 0.2f)
                rotateJoint("root", 0f, 1f, 0f, 360f * smoothstep(p))
                translateJoint("hips", 0f, 0.018f * sin(p * 2f * pi).coerceAtLeast(0f) * e, 0f)
                rotateJoint("upper_arm.L", 0.2f, 0f, -0.98f, 28f * e)
                rotateJoint("upper_arm.R", 0.2f, 0f, 0.98f, 28f * e)
                rotateJoint("forearm.L", 0.56f, 0f, -0.83f, 18f * e)
                rotateJoint("forearm.R", 0.56f, 0f, 0.83f, 18f * e)
                rotateJoint("head", 0f, 0f, 1f, 6f * sin(p * pi))
            }
            StageAction.NOD -> {
                val e = envelope(p, 0.15f, 0.2f)
                val nod = sin(p * 4f * pi).coerceAtLeast(0f)
                rotateJoint("head", 1f, 0f, 0f, 18f * nod * e)
                rotateJoint("neck", 1f, 0f, 0f, 6f * nod * e)
                rotateJoint("head", 0f, 0f, 1f, 7f * sin(p * 2f * pi) * e)
                rotateJoint("chest", 1f, 0f, 0f, 4f * nod * e)
            }
            StageAction.BOW -> {
                val e = envelope(p, 0.3f, 0.3f)
                rotateJoint("spine", 1f, 0f, 0f, 12f * e)
                rotateJoint("chest", 1f, 0f, 0f, 16f * e)
                rotateJoint("head", 1f, 0f, 0f, 12f * e)
                rotateJoint("upper_arm.L", 0.2f, 0f, -0.98f, 10f * e)
                rotateJoint("upper_arm.R", 0.2f, 0f, 0.98f, 10f * e)
            }
        }
    }
    private var fallback: Set<StageItem> = emptySet()
    override fun doFrame(frameTimeNanos: Long) {
        queued = false
        val swap = chain ?: return
        if (!active || window !== currentWindow() || surface?.isValid != true) return
        val animate = !isolated && ValueAnimator.areAnimatorsEnabled() && idle >= 0 && (!reducedMotion || activeAction != null)
        if (dirty || frameTimeNanos-lastFrame >= 30_000_000L) {
            val delta = ((frameTimeNanos-lastFrame)*1e-9f).coerceIn(0f,.067f)
            lastFrame = frameTimeNanos
            base?.instance?.animator?.let { animator ->
                if (isolated) {
                    animator.resetBoneMatrices()
                    return@let
                }
                if (animate) time += delta
                val idleTime = if (idle >= 0) time % max(.001f, animator.getAnimationDuration(idle)) else 0f
                if (idle >= 0) animator.applyAnimation(idle, idleTime)
                val action = activeAction
                if (action != null && actionTime >= 0f && animate) {
                    val duration = if (action == StageAction.WAVE && wave >= 0) animator.getAnimationDuration(wave) else action.duration
                    if (action == StageAction.WAVE && wave >= 0) {
                        animator.applyAnimation(wave, actionTime)
                        if (idle >= 0 && duration > 0f) {
                            val mix = envelope(actionTime / duration, .095f, .095f)
                            if (mix < 1f) animator.applyCrossFade(idle, idleTime, mix)
                        }
                    } else applyProcedural(action, (actionTime / max(.001f, duration)).coerceIn(0f, 1f))
                    actionTime += delta
                    if (actionTime >= duration) {
                        activeAction = null
                        actionTime = -1f
                        dirty = true
                    }
                }
                animator.updateBoneMatrices()
            }
            if (renderer.beginFrame(swap,frameTimeNanos)) {
                renderer.render(view); renderer.endFrame(); dirty = false
            }
        }
        if (dirty || animate) { queued = true; choreographer.postFrameCallback(this) }
    }
    fun close() {
        detach()
        hair?.let(::remove); hair = null
        layers.values.forEach(::remove); layers.clear()
        base?.let { scene.removeEntities(it.entities); loader.destroyAsset(it) }; base = null
        resources.destroy(); loader.destroy(); materials.destroyMaterials(); materials.destroy()
        engine.destroyView(view); engine.destroyRenderer(renderer); engine.destroyScene(scene)
        engine.destroyIndirectLight(ambient)
        engine.destroyEntity(key); entities.destroy(key)
        val entity = camera.entity
        engine.destroyCameraComponent(entity); entities.destroy(entity)
        engine.flushAndWait()
    }
}
