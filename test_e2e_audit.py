"""
E2E Test: Review Mode Audit (Comprehensive) on Development Environment
Tests the full workflow with Research and Competitor Analysis phases set to Automatic
"""
from playwright.sync_api import sync_playwright
import time
import os

def run_test():
    os.makedirs('screenshots', exist_ok=True)

    with sync_playwright() as p:
        # Launch headless Chromium browser
        browser = p.chromium.launch(headless=True)
        page = browser.new_page()
        page.set_viewport_size({"width": 1280, "height": 900})

        print("=" * 60)
        print("E2E TEST: Audit (Comprehensive) on Development Environment")
        print("=" * 60)

        # Step 1: Navigate to DesignForge Dashboard
        print("\n[Step 1] Navigating to localhost:4000...")
        page.goto('http://localhost:4000')
        page.wait_for_load_state('networkidle')
        page.screenshot(path='screenshots/01_initial_dashboard.png', full_page=True)
        print(f"  Page Title: {page.title()}")
        print("  Screenshot: 01_initial_dashboard.png")

        # Step 2: Wait for any existing review to complete
        print("\n[Step 2] Checking for active reviews...")
        start_button = page.locator('button:has-text("Review")').first
        button_text = start_button.inner_text()
        print(f"  Button state: {button_text}")

        if "Progress" in button_text:
            print("  Active review detected. Waiting for completion...")
            max_wait = 600  # 10 minutes
            elapsed = 0
            while elapsed < max_wait:
                page.wait_for_timeout(5000)  # Check every 5 seconds
                elapsed += 5

                button_text = start_button.inner_text()
                if "Progress" not in button_text:
                    print(f"  [{elapsed}s] Review completed! Button now shows: {button_text}")
                    break

                if elapsed % 30 == 0:
                    print(f"  [{elapsed}s] Still waiting for review to complete...")
                    page.screenshot(path=f'screenshots/wait_{elapsed}s.png', full_page=True)

        # Step 3: Configure Review Mode to "Audit (Comprehensive)"
        print("\n[Step 3] Setting Review Mode to 'Audit (Comprehensive)'...")
        review_mode_dropdown = page.locator('select').nth(0)
        current_mode = review_mode_dropdown.input_value()
        print(f"  Current Review Mode: {current_mode}")

        review_mode_dropdown.select_option(label="Audit (Comprehensive)")
        page.wait_for_timeout(500)
        new_mode = review_mode_dropdown.input_value()
        print(f"  New Review Mode: {new_mode}")
        page.screenshot(path='screenshots/02_review_mode_set.png', full_page=True)

        # Step 4: Verify Environment is set to Development
        print("\n[Step 4] Setting Environment to 'Local Development'...")
        env_dropdown = page.locator('select').nth(1)
        env_dropdown.select_option(label="Local Development")
        page.wait_for_timeout(500)
        print(f"  Environment set to: {env_dropdown.input_value()}")

        # Step 5: Set Research Phase to Automatic
        print("\n[Step 5] Setting Design Inspiration to 'Automatic'...")
        page.locator('div:has-text("Design Inspiration") >> text=Automatic').first.click()
        page.wait_for_timeout(300)
        print("  Design Inspiration: Automatic")

        # Step 6: Set Competitor Analysis to Automatic
        print("\n[Step 6] Setting Competitor Analysis to 'Automatic'...")
        page.locator('div:has-text("Competitor Analysis") >> text=Automatic').first.click()
        page.wait_for_timeout(300)
        print("  Competitor Analysis: Automatic")

        page.screenshot(path='screenshots/03_all_configured.png', full_page=True)
        print("  Screenshot: 03_all_configured.png")

        # Step 7: Start the Audit Review
        print("\n[Step 7] Starting Audit Review...")

        # Wait for button to be enabled
        start_button = page.locator('button:has-text("Start Review"), button:has-text("Review"):not(:has-text("Progress"))').first

        # Check if button is available
        try:
            start_button.wait_for(state="visible", timeout=5000)
            button_enabled = start_button.is_enabled()
            print(f"  Button enabled: {button_enabled}")

            if button_enabled:
                print(f"  Clicking: {start_button.inner_text()}")
                start_button.click()
                print("  Review started!")
            else:
                print("  Button is disabled - review may already be in progress")
        except:
            print("  Start button not found or review already in progress")
            # Check the current button state
            current_button = page.locator('button:has-text("Review")').first
            print(f"  Current button: {current_button.inner_text()}")

        page.wait_for_timeout(3000)
        page.screenshot(path='screenshots/04_review_started.png', full_page=True)
        print("  Screenshot: 04_review_started.png")

        # Step 8: Monitor Review Progress
        print("\n[Step 8] Monitoring Audit Review Progress...")

        max_wait_time = 900  # 15 minutes for comprehensive audit
        check_interval = 10
        elapsed = 0
        screenshot_count = 5
        last_status = ""

        while elapsed < max_wait_time:
            page.wait_for_timeout(check_interval * 1000)
            elapsed += check_interval

            # Check the Active Review section
            try:
                active_section = page.locator('text=Active Review').locator('xpath=../..')
                if active_section.count() > 0:
                    section_text = active_section.inner_text()

                    # Extract status
                    if "Running" in section_text:
                        status = "Running"
                        # Try to get more specific status
                        if "checkers" in section_text.lower():
                            status = "Running checkers"
                        elif "research" in section_text.lower():
                            status = "Research phase"
                        elif "competitor" in section_text.lower():
                            status = "Competitor analysis"
                        elif "generating" in section_text.lower():
                            status = "Generating report"
                    elif "Complete" in section_text:
                        status = "Complete"
                    else:
                        status = "In progress"

                    if status != last_status:
                        print(f"  [{elapsed}s] Status: {status}")
                        last_status = status

                    if status == "Complete":
                        print(f"  [{elapsed}s] AUDIT REVIEW COMPLETED!")
                        break
            except Exception as e:
                pass

            # Take periodic screenshots
            if elapsed % 60 == 0:  # Every minute
                screenshot_count += 1
                page.screenshot(path=f'screenshots/{screenshot_count:02d}_progress_{elapsed}s.png', full_page=True)
                print(f"  [{elapsed}s] Screenshot saved")

            # Check for the button state change
            button = page.locator('button:has-text("Review")').first
            if button.count() > 0:
                btn_text = button.inner_text()
                if "Start" in btn_text and "Progress" not in btn_text:
                    print(f"  [{elapsed}s] Review appears complete - button shows: {btn_text}")
                    break

        # Final screenshot
        page.screenshot(path='screenshots/99_final_state.png', full_page=True)
        print("\n  Final Screenshot: 99_final_state.png")

        # Step 9: Capture and Display Results
        print("\n[Step 9] Capturing Final Results...")
        print("-" * 40)

        # Get stats
        try:
            total_runs = page.locator('text=Total Runs').locator('xpath=..').inner_text()
            print(f"  {total_runs}")
        except:
            pass

        try:
            issues = page.locator('text=Issues Found').locator('xpath=..').inner_text()
            print(f"  {issues}")
        except:
            pass

        try:
            critical = page.locator('text=Critical Issues').locator('xpath=..').inner_text()
            print(f"  {critical}")
        except:
            pass

        try:
            success = page.locator('text=Success Rate').locator('xpath=..').inner_text()
            print(f"  {success}")
        except:
            pass

        # Check recent runs for our audit
        print("\n  Recent Runs:")
        recent_items = page.locator('text=Recent Runs').locator('xpath=../..').locator('div:has-text("Complete"), div:has-text("designforge")')
        for i in range(min(3, recent_items.count())):
            try:
                text = recent_items.nth(i).inner_text()
                if text.strip():
                    print(f"    - {text[:100]}")
            except:
                pass

        print("-" * 40)
        print("\n" + "=" * 60)
        print("E2E TEST COMPLETE")
        print("=" * 60)
        print("\nTest Configuration:")
        print("  - Review Mode: Audit (Comprehensive)")
        print("  - Environment: Local Development")
        print("  - Codebase: C:\\Users\\samro\\GitHub\\designforge")
        print("  - Design Inspiration: Automatic")
        print("  - Competitor Analysis: Automatic")
        print("\nScreenshots saved in ./screenshots/ directory")

        browser.close()

if __name__ == "__main__":
    run_test()
