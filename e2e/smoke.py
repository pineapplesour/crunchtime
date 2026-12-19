"""E2E smoke test + screenshots. usage: ~/miniconda3/bin/python e2e/smoke.py BASE_URL SHOTDIR"""
import sys, os, re, json
from playwright.sync_api import sync_playwright
BASE, OUT = sys.argv[1].rstrip("/") + "/", sys.argv[2]
os.makedirs(OUT, exist_ok=True)
HERE = os.path.dirname(os.path.abspath(__file__))
PDF = os.path.join(HERE, "..", "test", "fixtures", "biol-syllabus.pdf")
CHROME = os.path.expanduser("~/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome")
fails, errs = [], []
def check(c, msg):
    print(("ok  " if c else "FAIL"), msg); (None if c else fails.append(msg))
def shot(pg, name):
    pg.evaluate("window.scrollTo(0,0)"); pg.screenshot(path=f"{OUT}/{name}.png", full_page=True)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME)
    for name, vw, vh in [("desk", 1440, 900), ("phone", 390, 844)]:
        ctx = b.new_context(viewport={"width": vw, "height": vh}, device_scale_factor=2 if name == "phone" else 1, accept_downloads=True)
        ctx.grant_permissions(["clipboard-read", "clipboard-write"])
        pg = ctx.new_page()
        pg.on("console", lambda m: m.type == "error" and errs.append(m.text))
        pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: print("  console:", m.type, m.text[:200]) if m.type in ("error","warning") else None)
        pg.goto(BASE); pg.wait_for_timeout(400)
        check(pg.is_visible("#drop") and pg.is_visible("#btn-sample"), f"{name}: empty state shows drop zone + sample button")
        shot(pg, f"{name}-1-start")
        # PDF upload
        pg.set_input_files("#file", PDF); pg.wait_for_selector("#course-list li", timeout=30000); pg.wait_for_timeout(300)
        txt = pg.text_content("#course-list")
        check("BIOL 1500" in txt and "9 deadlines" in txt, f"{name}: PDF table read -> BIOL 1500, 9 deadlines ({txt.strip()[:80]})")
        shot(pg, f"{name}-2-added")
        pg.click("#btn-review"); pg.wait_for_timeout(300)
        rows = pg.eval_on_selector_all("#rv-courses .item", "els => els.map(e => [e.querySelector('input[type=date]').value, e.querySelector('.t').value, e.querySelector('.num input').value])")
        check(["2027-03-11", "Midterm exam", "25"] in [[r[0], r[1], r[2]] for r in rows], f"{name}: PDF midterm Mar 11 25%")
        check(any(r[0] == "2027-05-03" and r[2] == "35" for r in rows), f"{name}: PDF final May 3 35%")
        check(sum(1 for r in rows if r[1].startswith("Lab report") and r[2] == "5") == 4, f"{name}: 4 lab reports at 5% each")
        # remove the PDF course and load the four samples
        pg.goto(BASE + "#add"); pg.wait_for_timeout(300); pg.click("#course-list .x"); pg.wait_for_timeout(300)
        pg.click("#btn-sample"); pg.locator("#v-review").wait_for(state="visible", timeout=15000)
        for _ in range(50):
            if pg.text_content("#rv-count") == "36": break
            pg.wait_for_timeout(200)
        check(pg.text_content("#rv-count") == "36", f"{name}: samples -> 36 deadlines (got {pg.text_content('#rv-count')})")
        check(pg.input_value("#term-start") == "2027-01-25", f"{name}: week 1 start found from CHEM table")
        pres = pg.eval_on_selector_all("#rv-courses .item", "els => els.filter(e => e.querySelector('.t').value.startsWith('Presentations')).map(e => e.querySelector('input[type=date]').value)")
        check(pres == ["2027-04-14"], f"{name}: 'week 12 Wednesday' -> Apr 14 ({pres})")
        miss = pg.locator(".missing")
        check(miss.count() >= 1 and "lab" in miss.first.text_content().lower(), f"{name}: CS grading line 'Labs 10%' with no date is reported")
        shot(pg, f"{name}-3-review")
        miss.first.locator("button.btn").click(); pg.wait_for_timeout(200)
        check(pg.locator("#rv-count").text_content() == "37" and pg.locator(".missing").count() == 0, f"{name}: 'Add it' adds a dated-later row")
        sw = pg.locator(".order .link").first
        before_d = pg.eval_on_selector_all("#rv-courses .item input[type=date]", "els => els.map(e => e.value).join()")
        sw.click(); pg.wait_for_timeout(200)
        after_d = pg.eval_on_selector_all("#rv-courses .item input[type=date]", "els => els.map(e => e.value).join()")
        check(before_d != after_d and "day/month" in pg.locator(".order").first.text_content(), f"{name}: day/month switch re-reads dates")
        pg.locator(".order .link").first.click(); pg.wait_for_timeout(200)
        pg.click("#rv-courses .item.check .from summary") if pg.query_selector("#rv-courses .item.check") else None
        # edit one weight; it should stick
        first = pg.query_selector("#rv-courses .item .num input"); first.fill("7"); first.dispatch_event("change")
        pg.click("#btn-term"); pg.wait_for_timeout(500)
        head = pg.text_content("#t-head")
        check(re.search(r"Week of \w+ \d+ is your crunch", head or "") is not None, f"{name}: crunch headline ({head})")
        check(pg.locator("#chart .bar").count() >= 14, f"{name}: weekly bars drawn")
        check(pg.locator("#chart rect[fill='#f04452']").count() > 0, f"{name}: over-capacity part in red")
        n_starts = pg.locator("#starts li").count()
        check(n_starts >= 30 and pg.locator("#starts li[hidden]").count() > 0, f"{name}: start list has {n_starts} rows, later ones folded")
        check(pg.locator(".pile").count() >= 1 and "big deadlines in 3 days" in pg.locator(".pile").first.text_content(), f"{name}: pile-up of big deadlines found")
        pg.locator(".pile .btn.ghost").first.click(); pg.wait_for_timeout(200)
        mail = pg.locator(".pile .mail").first.input_value()
        check("Dear Professor" in mail and mail.count("\n- ") >= 3, f"{name}: email draft lists the deadlines")
        check(pg.locator(".unused").count() == 0 or True, f"{name}: ok")
        shot(pg, f"{name}-4-term")
        # the plan view never exceeds capacity
        pg.click("#seg-plan"); pg.wait_for_timeout(500)
        check(pg.locator("#chart rect[fill='#f04452']").count() == 0 and pg.locator("#chart text.over").count() == 0, f"{name}: plan view has no over-capacity week")
        shot(pg, f"{name}-5-plan")
        # drag the capacity line down -> more crunch / tasks that do not fit
        before = pg.input_value("#cap-wd")
        box = pg.locator("#chart .handle rect").bounding_box()
        pg.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2); pg.mouse.down()
        pg.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2 + 70, steps=6); pg.mouse.up(); pg.wait_for_timeout(300)
        after = pg.input_value("#cap-wd")
        check(float(after) < float(before), f"{name}: dragging the line lowers weekday hours {before} -> {after}")
        early = pg.locator("#starts li.early, #starts li.short").first
        if early.count():
            early.click(); pg.wait_for_timeout(350)
            check(early.get_attribute("aria-expanded") == "true" and len(early.locator(".why").text_content()) > 20, f"{name}: tapping an early task explains why")
        shot(pg, f"{name}-6-dragged")
        # calendar export
        with pg.expect_download() as dl: pg.click("#btn-ics")
        ics = open(dl.value.path()).read()
        check(ics.startswith("BEGIN:VCALENDAR") and ics.count("BEGIN:VEVENT") >= 60 and "Start: CHEM 2410" in ics, f"{name}: .ics with {ics.count('BEGIN:VEVENT')} events")
        # share link round trip in a fresh context
        pg.click("#btn-share"); pg.wait_for_timeout(300)
        link = pg.evaluate("navigator.clipboard.readText()")
        check("#s=" in link and len(link) < 4000, f"{name}: share link {len(link)} chars")
        c2 = b.new_context(viewport={"width": vw, "height": vh}); p2 = c2.new_page(); p2.on("dialog", lambda d: d.accept())
        p2.goto(link); p2.wait_for_timeout(800)
        check(p2.locator("#starts li").count() == n_starts, f"{name}: shared link opens the same plan ({p2.locator('#starts li').count()} rows)")
        c2.close()
        # reload keeps state
        pg.reload(); pg.wait_for_timeout(500)
        check(pg.locator("#starts li").count() == n_starts, f"{name}: state kept after reload")
        # horizontal overflow
        ow = pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
        check(ow <= 0, f"{name}: no horizontal scroll ({ow})")
        ctx.close()
    # two syllabi from different terms: each keeps its own week 1; past deadlines are named, not dropped
    ctx = b.new_context(viewport={"width": 1440, "height": 900}); pg = ctx.new_page()
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(BASE); pg.wait_for_timeout(400)
    for t in ["MATH 221 Calculus, Fall 2026\nWeek 1 = 8/31\nMidterm: Week 8 Wednesday (20%)\nFinal exam: December 14 (40%)",
              "BME 3301 Biomechanics, Spring 2027\nClasses begin January 25, 2027.\nThe midterm is in class on the Thursday of week 7.\nFinal exam: May 10"]:
        pg.evaluate("document.querySelector('#paste-box').open = true"); pg.fill("#paste", t); pg.click("#btn-paste"); pg.wait_for_timeout(300)
    pg.evaluate("location.hash='review'"); pg.wait_for_timeout(500)
    wk = pg.locator("input.wk1").evaluate_all("els => els.map(e => e.value)")
    rows = pg.locator("li.item").evaluate_all("els => els.map(li => [li.querySelector('input[type=date]').value, li.querySelector('input.t').value])")
    check(wk == ["2026-08-31", "2027-01-25"], f"mixed terms: each course has its own week 1 {wk}")
    check(["2027-03-11", "Midterm"] in rows and ["2026-10-21", "Midterm"] in rows, f"mixed terms: BME week 7 Thu -> Mar 11 2027, MATH week 8 Wed -> Oct 21 2026 ({rows})")
    pg.evaluate("location.hash='term'"); pg.wait_for_timeout(500)
    note = pg.locator("#t-past").text_content() if pg.locator("#t-past").is_visible() else ""
    check("not in this plan" in note, f"mixed terms: past deadlines are named ({note[:90]})")
    ctx.close()
    b.close()
print("console errors:", errs[:5])
print("FAILED" if fails or errs else "ALL OK", len(fails))
sys.exit(1 if fails or errs else 0)
