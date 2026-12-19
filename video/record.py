"""Record the Crunchtime demo video by driving the real app, with narration timed to each scene.

usage: python video/record.py BASE_URL OUT_DIR
  1. edge-tts narrates each scene of video/scenes.json
  2. Playwright drives the app; CDP screencast frames are kept with wall-clock timestamps
  3. ffmpeg builds a constant 30 fps video and lays the narration under it -> OUT_DIR/demo.mp4 (+ demo.srt)
Captions are drawn on the page (bottom bar), so the video and the .srt say the same thing.
"""
import sys, os, json, time, subprocess, re, base64
from playwright.sync_api import sync_playwright

BASE, OUT = sys.argv[1].rstrip("/") + "/", os.path.abspath(sys.argv[2])
HERE = os.path.dirname(os.path.abspath(__file__))
os.makedirs(OUT, exist_ok=True)
W, H = 1280, 800
EDGE = os.path.expanduser("~/miniconda3/bin/edge-tts")
VOICE = "en-US-AndrewNeural"
CHROME = os.path.expanduser("~/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome")
scenes = json.load(open(os.path.join(HERE, "scenes.json")))
for s in scenes:
    mp3 = os.path.join(OUT, f"tts_{s['id']}.mp3")
    if not os.path.exists(mp3):
        subprocess.run([EDGE, "--voice", VOICE, "--rate=+6%", "--text", s["say"], "--write-media", mp3], check=True, capture_output=True)
    s["dur"] = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mp3], capture_output=True, text=True).stdout.strip())
    print(s["id"], round(s["dur"], 1), flush=True)

OVERLAY = """
(() => { if (document.getElementById('demo-cap')) return;
  const st = document.createElement('style');
  st.textContent = `#demo-cap{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);max-width:1040px;width:max-content;background:rgba(25,31,40,.88);color:#fff;font:600 21px/1.4 -apple-system,Segoe UI,sans-serif;padding:12px 22px;border-radius:14px;z-index:2147483646;text-align:center;pointer-events:none}
  #demo-cap:empty{display:none} #demo-cur{position:fixed;left:640px;top:400px;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:rgba(49,130,246,.35);border:2px solid #3182f6;z-index:2147483647;pointer-events:none;transition:left .55s ease,top .55s ease}`;
  document.documentElement.appendChild(st);
  const c = document.createElement('div'); c.id = 'demo-cap'; document.documentElement.appendChild(c);
  const k = document.createElement('div'); k.id = 'demo-cur'; document.documentElement.appendChild(k);
})()"""
srt, PUMP = [], [None]
t0 = None


def now(): return time.monotonic() - t0  # monotonic: the WSL wall clock gets stepped
def nap(sec=0.05):
    PUMP[0].wait_for_timeout(int(sec * 1000)) if PUMP[0] else time.sleep(sec)


def cap(pg, text):
    pg.evaluate(OVERLAY); pg.evaluate("t => { document.getElementById('demo-cap').textContent = t }", text)


def chunks(text):
    parts = re.split(r"(?<=[.!?:])\s+", text); out, cur = [], ""
    for p in parts:
        if len(cur) + len(p) > 110 and cur: out.append(cur); cur = p
        else: cur = (cur + " " + p).strip()
    return out + ([cur] if cur else [])


def scene(pg, sid, actions):
    s = next(x for x in scenes if x["id"] == sid); start = now(); s["start"] = start
    parts = chunks(s["say"]); total = sum(len(p) for p in parts); marks, acc = [], 0
    for p in parts: marks.append((start + s["dur"] * acc / total, p)); acc += len(p)
    st = {"i": 0}
    def tick():
        while st["i"] < len(marks) and now() >= marks[st["i"]][0]:
            cap(pg, marks[st["i"]][1]); st["i"] += 1
    tick(); actions(tick)
    ta = now()
    while now() < start + s["dur"] + 0.6: tick(); nap()
    print("scene", sid, "actions", round(ta - start, 1), "total", round(now() - start, 1), flush=True)
    for k, (t, p) in enumerate(marks):
        srt.append((t, marks[k + 1][0] if k + 1 < len(marks) else start + s["dur"] + 0.3, p))


def wait(sec, tick):
    t = time.monotonic()
    while time.monotonic() - t < sec: tick(); nap(0.05)


def move(pg, sel, tick, dx=None, dy=None):
    box = pg.locator(sel).first.bounding_box()
    x = box["x"] + (box["width"] / 2 if dx is None else dx); y = box["y"] + (box["height"] / 2 if dy is None else dy)
    pg.evaluate(OVERLAY)
    pg.evaluate("([x,y]) => { const c = document.getElementById('demo-cur'); c.style.left = x + 'px'; c.style.top = y + 'px'; }", [x, y])
    wait(0.65, tick); return x, y


def click(pg, sel, tick, pause=0.5, dx=None, dy=None):
    x, y = move(pg, sel, tick, dx, dy)
    if dx is None: pg.locator(sel).first.click()
    else:  # re-measure after the cursor animation: a smooth scroll may still have been moving the page
        box = pg.locator(sel).first.bounding_box(); pg.mouse.click(box["x"] + dx, box["y"] + (box["height"] / 2 if dy is None else dy))
    wait(pause, tick)


def scroll_to(pg, y, tick, sec=0.8):
    pg.evaluate("y => window.scrollTo({top: y, behavior: 'smooth'})", y); wait(sec, tick)


CARD = """<html><body style="margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:#fff;font-family:-apple-system,Segoe UI,sans-serif;color:#191f28">
<div style="max-width:1080px;padding:40px">%s</div></body></html>"""
TITLE = CARD % """<div style="font-size:26px;font-weight:700;color:#3182f6;margin-bottom:24px">Crunchtime</div>
<div style="font-size:60px;font-weight:800;line-height:1.15;letter-spacing:-.03em">See your crunch weeks<br><span style="color:#3182f6">before</span> they happen.</div>
<div style="font-size:24px;color:#4e5968;margin-top:30px;background:#f2f4f6;border-radius:16px;padding:16px 22px;display:inline-block">Division: <b>College/University</b> &middot; Solo &middot; Hyeongbin Park, Yonsei University</div>"""
WHY = CARD % """<div style="font-size:24px;color:#6b7684;margin-bottom:18px">Five syllabi. Each one looks fine.</div>
<div style="display:flex;gap:14px;margin-bottom:34px">%s</div>
<div style="font-size:46px;font-weight:800;letter-spacing:-.02em">Nobody adds them up.</div>
<div style="font-size:28px;color:#4e5968;margin-top:12px">Week of Mar 29: <span style="color:#f04452;font-weight:800">2 exams + a paper + a project proposal</span></div>""" % "".join(
    f'<div style="flex:1;background:#f2f4f6;border-radius:16px;padding:16px;font-size:18px;line-height:1.7"><b>{c}</b><br>{d}</div>' for c, d in [
        ("CHEM 2410", "Midterm 2 &middot; Apr 1"), ("PSYC 1100", "Exam 2 &middot; Mar 31<br>Paper 2 &middot; Apr 2"), ("CS 1110", "Proposal &middot; Mar 26"), ("HIST 2050", "Essay 2 &middot; Apr 2"), ("BIOL 1500", "Lab report 3 &middot; Mar 23")])
HOW = CARD % """<div style="font-size:40px;font-weight:800;letter-spacing:-.02em;margin-bottom:26px">How it works</div>
<table style="font-size:23px;border-collapse:collapse;width:100%;background:#f2f4f6;border-radius:18px;line-height:1.45">
<tr><td style="padding:16px 24px;font-weight:700;width:230px">Read</td><td style="padding:16px 24px 16px 0">pdf.js in the browser, rows rebuilt from text positions</td></tr>
<tr style="border-top:1px solid #e5e8eb"><td style="padding:16px 24px;font-weight:700">Find</td><td style="padding:16px 24px 16px 0">rules, not AI: US / UK / Korean dates, "Week 7 Thu", windows, tables and prose, weights matched from the grading section</td></tr>
<tr style="border-top:1px solid #e5e8eb"><td style="padding:16px 24px;font-weight:700">Plan</td><td style="padding:16px 24px 16px 0">walk backwards from the last deadline; each day's hours go to the task due soonest &rarr; latest safe start</td></tr>
<tr style="border-top:1px solid #e5e8eb"><td style="padding:16px 24px;font-weight:700">Private</td><td style="padding:16px 24px 16px 0">no server, no account, works offline; CSP blocks every outside connection</td></tr></table>"""
ACC = CARD % """<div style="font-size:40px;font-weight:800;letter-spacing:-.02em;margin-bottom:10px">Tested on real syllabi</div>
<div style="font-size:22px;color:#6b7684;margin-bottom:28px">24 public syllabi, 24 universities. Answer keys committed before each run.</div>
<div style="display:flex;gap:18px">
<div style="flex:1;background:#fff1f1;border-radius:18px;padding:22px"><div style="font-size:20px;color:#4e5968">First blind run</div><div style="font-size:64px;font-weight:800;color:#f04452">58%</div><div style="font-size:19px;color:#4e5968">overfitted to my own samples</div></div>
<div style="flex:1;background:#f2f4f6;border-radius:18px;padding:22px"><div style="font-size:20px;color:#4e5968">Fresh held-out set, 12 more universities</div><div style="font-size:64px;font-weight:800;color:#191f28">59%</div><div style="font-size:19px;color:#4e5968">52 of 88 found. So: never miss silently.</div></div>
<div style="flex:1;background:#e8f3ff;border-radius:18px;padding:22px"><div style="font-size:20px;color:#4e5968">Same set, measured again</div><div style="font-size:64px;font-weight:800;color:#3182f6">81%</div><div style="font-size:19px;color:#4e5968">found, or one click away (a bit optimistic)</div></div></div>
<div style="font-size:20px;color:#4e5968;margin-top:26px">AI use: Claude as a coding assistant. Narration is synthetic. Built during Cosmo Hacks.</div>"""
CLOSE = CARD % """<div style="font-size:26px;font-weight:700;color:#3182f6;margin-bottom:24px">Crunchtime</div>
<div style="font-size:56px;font-weight:800;line-height:1.2;letter-spacing:-.03em">See your crunch weeks<br>before they happen.</div>
<div style="font-size:23px;color:#6b7684;margin-top:26px">crunchtime-plan.pages.dev &middot; github.com/pineapplesour/crunchtime<br>Hyeongbin Park, Biomedical Engineering, Yonsei University &middot; College/University division</div>"""

PDF = os.path.join(HERE, "..", "test", "fixtures", "biol-syllabus.pdf")

def top_of(pg, sel): return pg.evaluate("s => document.querySelector(s).getBoundingClientRect().top + window.scrollY", sel)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME)
    ctx = b.new_context(viewport={"width": W, "height": H}, bypass_csp=True, accept_downloads=True)  # bypass only so the recorder can draw captions
    ctx.grant_permissions(["clipboard-read", "clipboard-write"])
    pg = ctx.new_page(); PUMP[0] = pg; pg.on("dialog", lambda d: d.dismiss())
    pg.goto(BASE); pg.wait_for_load_state("networkidle"); pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_load_state("networkidle")
    fdir = os.path.join(OUT, "frames"); os.makedirs(fdir, exist_ok=True)
    for f in os.listdir(fdir): os.remove(os.path.join(fdir, f))
    frames = []; cdp = ctx.new_cdp_session(pg)
    def on_frame(ev):
        fn = os.path.join(fdir, f"{len(frames):05d}.jpg")
        open(fn, "wb").write(base64.b64decode(ev["data"])); frames.append((time.monotonic(), fn))
        try: cdp.send("Page.screencastFrameAck", {"sessionId": ev["sessionId"]})
        except Exception: pass
    cdp.on("Page.screencastFrame", on_frame)
    pg.set_content(TITLE)
    cdp.send("Page.startScreencast", {"format": "jpeg", "quality": 92, "maxWidth": W, "maxHeight": H, "everyNthFrame": 1})
    t0 = time.monotonic()
    scene(pg, "title", lambda tick: None)
    scene(pg, "why", lambda tick: pg.set_content(WHY))

    def pdf(tick):
        pg.goto(BASE + "?v=1#add"); pg.wait_for_load_state("networkidle"); wait(0.8, tick)
        move(pg, "#drop", tick); pg.set_input_files("#file", PDF)
        pg.wait_for_selector("#course-list li", timeout=20000); wait(0.5, tick); move(pg, "#course-list li", tick)
    scene(pg, "pdf", pdf)

    def samples(tick):
        pg.evaluate("() => { const s = JSON.parse(localStorage.getItem('crunchtime.v1')); s.courses = []; localStorage.setItem('crunchtime.v1', JSON.stringify(s)); }")
        pg.goto(BASE + "?v=2#add"); pg.wait_for_load_state("networkidle"); wait(0.4, tick)
        click(pg, "#btn-sample", tick, pause=1.0)
        # put the BIOL PDF back as a fifth course
        pg.evaluate("location.hash = 'add'"); wait(0.5, tick); pg.locator("#drop").wait_for(state="visible"); pg.set_input_files("#file", PDF); pg.wait_for_function("document.querySelectorAll('#course-list li').length === 5", timeout=20000)
        move(pg, "#course-list li:nth-child(5)", tick); wait(0.6, tick); click(pg, "#btn-review", tick, pause=0.6)
    scene(pg, "samples", samples)

    def check(tick):
        y = pg.evaluate("() => { const e = [...document.querySelectorAll('.item.check')].find(x => x.querySelector('.t').value.startsWith('Presentations')); return e.getBoundingClientRect().top + scrollY; }")
        scroll_to(pg, y - 300, tick, 1.0)
        sel = ".item.check .from summary"
        pg.evaluate("() => { const e = [...document.querySelectorAll('.item.check')].find(x => x.querySelector('.t').value.startsWith('Presentations')); e.querySelector('details').open = true; e.id = 'demo-pres'; }")
        move(pg, "#demo-pres .src", tick); wait(1.8, tick)
        scroll_to(pg, top_of(pg, ".missing") - 250, tick, 1.0); move(pg, ".missing p", tick); wait(3.2, tick)
        pg.evaluate("() => { const d = document.querySelector('.unused'); if (d) d.open = true; }")
        if pg.locator(".unused").count(): scroll_to(pg, top_of(pg, ".unused") - 200, tick, 0.8); move(pg, ".unused li .link", tick)
    scene(pg, "check", check)

    def term(tick):
        scroll_to(pg, 0, tick, 0.4); click(pg, ".steps a[data-step=term]", tick, pause=1.0)
        move(pg, "#t-head em", tick); wait(1.5, tick); move(pg, "#chart text.over", tick)
    scene(pg, "term", term)

    def drag(tick):
        box = pg.locator("#chart .handle rect").bounding_box(); x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        pg.evaluate("([x,y]) => { const c = document.getElementById('demo-cur'); c.style.left = x + 'px'; c.style.top = y + 'px'; }", [x, y]); wait(0.7, tick)
        pg.mouse.move(x, y); pg.mouse.down()
        for k in range(1, 16):
            pg.mouse.move(x, y + 4 * k); pg.evaluate("([x,y]) => { const c = document.getElementById('demo-cur'); c.style.transition='none'; c.style.left = x + 'px'; c.style.top = y + 'px'; }", [x, y + 4 * k]); wait(0.08, tick)
        wait(0.6, tick)
        for k in range(15, -1, -1):
            pg.mouse.move(x, y + 4 * k); pg.evaluate("([x,y]) => { const c = document.getElementById('demo-cur'); c.style.left = x + 'px'; c.style.top = y + 'px'; }", [x, y + 4 * k]); wait(0.06, tick)
        pg.mouse.up(); pg.evaluate("() => document.getElementById('demo-cur').style.transition = ''")
    scene(pg, "drag", drag)

    def plan(tick):
        click(pg, "#seg-plan", tick, pause=1.5); move(pg, "#chart", tick)
    scene(pg, "plan", plan)

    def pileup(tick):
        scroll_to(pg, top_of(pg, "#pileups") - 140, tick, 1.0); move(pg, ".pile-h", tick); wait(1.5, tick)
        click(pg, ".pile .btn.ghost", tick, pause=0.8); move(pg, ".pile .mail", tick)
    scene(pg, "pileup", pileup)

    def starts(tick):
        scroll_to(pg, top_of(pg, "#starts") - 120, tick, 1.0)
        target = "#starts li.early"
        pg.evaluate("() => { const e = [...document.querySelectorAll('#starts li')].find(x => /Final research paper/.test(x.textContent)); if (e) { e.hidden = false; e.id = 'demo-paper'; } }")
        if pg.locator("#demo-paper").count(): target = "#demo-paper"
        scroll_to(pg, top_of(pg, target) - 260, tick, 1.0)
        click(pg, target, tick, pause=0.6); move(pg, target + " .why", tick)
    scene(pg, "starts", starts)

    def export(tick):
        with pg.expect_download():
            click(pg, "#btn-ics", tick, pause=1.2)
        click(pg, "#btn-share", tick, pause=1.0)
    scene(pg, "export", export)
    scene(pg, "how", lambda tick: pg.set_content(HOW))
    scene(pg, "accuracy", lambda tick: pg.set_content(ACC))
    scene(pg, "close", lambda tick: pg.set_content(CLOSE))
    wait(1.0, lambda: None)
    t_end = time.monotonic()
    cdp.send("Page.stopScreencast"); ctx.close(); b.close()

keep = sorted(frames)
seq = os.path.join(OUT, "seq"); os.makedirs(seq, exist_ok=True)
for f in os.listdir(seq): os.remove(os.path.join(seq, f))
j, nout = 0, int((t_end - t0) * 30)
for k in range(nout):
    t = t0 + k / 30
    while j + 1 < len(keep) and keep[j + 1][0] <= t: j += 1
    os.symlink(keep[j][1], os.path.join(seq, f"{k:06d}.jpg"))
vid = os.path.join(OUT, "screen.mp4")
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", "30", "-i", os.path.join(seq, "%06d.jpg"), "-vf", f"scale={W}:{H}",
                "-c:v", "libx264", "-preset", "veryfast", "-crf", "16", "-pix_fmt", "yuv420p", vid], check=True)


def ts(t):
    t = max(t, 0); h = int(t // 3600); m = int(t % 3600 // 60); s = t % 60
    return f"{h:02d}:{m:02d}:{s:06.3f}".replace(".", ",")


with open(os.path.join(OUT, "demo.srt"), "w") as f:
    for i, (a, bb, txt) in enumerate(srt, 1): f.write(f"{i}\n{ts(a)} --> {ts(bb)}\n{txt}\n\n")
inputs, fl = ["-i", vid], []
for k, s in enumerate(scenes):
    inputs += ["-i", os.path.join(OUT, f"tts_{s['id']}.mp3")]; fl.append(f"[{k + 1}:a]adelay={int(s['start'] * 1000)}:all=1[a{k}]")
mix = "".join(f"[a{k}]" for k in range(len(scenes))) + f"amix=inputs={len(scenes)}:normalize=0,loudnorm=I=-16:TP=-1.5[a]"
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *inputs, "-filter_complex", ";".join(fl) + ";" + mix, "-map", "0:v", "-map", "[a]",
                "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-r", "30", "-c:a", "aac", "-b:a", "160k",
                os.path.join(OUT, "demo.mp4")], check=True)
json.dump([{k: s[k] for k in ("id", "say", "start", "dur")} for s in scenes], open(os.path.join(OUT, "timeline.json"), "w"), indent=1)
print("done", os.path.join(OUT, "demo.mp4"), round(t_end - t0, 1), "s")
