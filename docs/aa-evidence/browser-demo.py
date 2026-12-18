# Optional real-browser test. Run ON then OFF against one freshly seeded local database.
# Requires Python and Playwright; see AA_MILESTONE3.md.
import os, json, time, sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
flag = sys.argv[1]
out = Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox','--disable-dev-shm-usage','--no-proxy-server','--no-zygote'])
    student = browser.new_context(viewport={'width':950,'height':750}).new_page()
    staff = browser.new_context(viewport={'width':950,'height':750}).new_page()
    frames = []
    def on_socket(ws):
        ws.on('framereceived', lambda payload: frames.append(json.loads(payload)) if isinstance(payload,str) else None)
    student.on('websocket', on_socket)
    def login(page, email, password):
        page.goto('http://127.0.0.1:5173')
        page.get_by_label('Email').fill(email)
        page.get_by_label('Password').fill(password)
        page.get_by_role('button', name='Login', exact=True).click()
        expect(page.get_by_role('button', name='Logout')).to_be_visible(timeout=15000)
    login(student, 'student@guc.de', 'Student123!')
    login(staff, 'weber@guc.de', 'Staff123!')
    student.get_by_label('Service').select_option(label='Academic Advising (30 min)' if flag=='true' else 'Thesis Meeting (30 min)')
    student.get_by_role('button', name='Select', exact=True).first.click()
    student.get_by_role('button', name='Confirm booking request').click()
    expect(student.get_by_role('heading', name='My bookings', exact=False)).to_be_visible()
    student.get_by_role('button', name='Notifications', exact=False).click()
    expect(student.get_by_text('WebSocket connected')).to_be_visible()
    # Ensure booking is listed and identify its PENDING entry in staff UI.
    staff.get_by_role('button', name='Refresh', exact=True).click()
    pending = staff.locator('article').filter(has=staff.get_by_role('button',name='Confirm booking',exact=True)).first
    expect(pending).to_be_visible(timeout=10000)
    # Capture new message using both UI and WebSocket frames.
    started = time.monotonic()
    pending.get_by_role('button', name='Confirm booking', exact=True).click()
    expect(staff.get_by_text('CONFIRMED', exact=True)).to_have_count(2 if flag == 'true' else 3,timeout=10000)
    # Confirmed row is guaranteed new for ON, fresh browser run might have old confirmed data for OFF.
    if flag == 'true':
        expect(student.get_by_text('Your booking has been confirmed.', exact=True)).to_have_count(1,timeout=5000)
        assert any(m.get('notification',{}).get('status')=='CONFIRMED' for m in frames), frames
        elapsed = round((time.monotonic()-started)*1000)
        student.screenshot(path=str(out/'student-live-on.png'))
        staff.screenshot(path=str(out/'staff-confirmed-on.png'))
        print(f'PASS flag ON: authenticated student received CONFIRMED frame; notification visible without manual refresh ({elapsed} ms from staff click).',flush=True)
    else:
        expect(student.get_by_text('Your booking has been confirmed.',exact=True)).to_have_count(2,timeout=20000)
        assert not any(m.get('notification',{}).get('status')=='CONFIRMED' for m in frames), frames
        elapsed = round((time.monotonic()-started)*1000)
        student.screenshot(path=str(out/'student-polling-off.png'))
        print(f'PASS flag OFF: second confirmed notification recovered by REST polling, no CONFIRMED frame ({elapsed} ms from staff click).',flush=True)
    browser.close()
