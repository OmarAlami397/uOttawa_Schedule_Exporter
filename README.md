# Schedule Exporter for uOttawa

A Chrome extension that turns your uoZone class or exam schedule into an iCalendar (`.ics`) file. You can edit the details and check a weekly preview before downloading. Each class meeting becomes a weekly series within its date range. Each exam becomes a single event.

## Install in Chrome

1. Install Node.js **22.12.0 or newer** and npm. From the project directory, run the following commands.

   ```sh
   npm ci
   npm run build
   ```

2. Open `chrome://extensions` and enable **Developer mode**.
3. Select **Load unpacked** and choose the `dist/` folder created by the build.

## Export your schedule

1. In uoZone, open **My Class Schedule** or **My Exam Schedule** and wait for the entries to load. With that tab active, open **Schedule Exporter for uOttawa** from Chrome's extensions menu and select **Review schedule**.
2. In **Edit events**, expand a course to change its name, or expand a meeting or exam to edit its dates, times, or location. Remove any event or whole course you want to leave out. **Undo** restores the most recent removal for ten seconds.
3. Open **Weekly preview** to check meeting times and overlaps. Select an event to edit it. An overlap can be exported. If an event is missing a required detail, such as a class weekday, correct or remove it before exporting.
4. Select **Create .ICS file**. The confirmation shows the event count and filename, either `uOttawa_Class_Schedule.ics` or `uOttawa_Exam_Schedule.ics`. Use your calendar's import option to select that file and the destination calendar. To export both schedules, repeat the steps on the other page.

**Edits save automatically.** Closing the popup keeps your review. Reopen it to pick up where you left off. From the menu, select **Resume review** to continue or **Discard** to delete the saved review. With a schedule page open, **Start a new review** replaces it with a fresh read. After a download, **Back to review** lets you continue editing. **Refresh courses** or **Refresh exams** reads the active schedule again and replaces your edits and removals if the refresh succeeds.

Google sign-in is optional. The extension creates the file locally and works while signed out of Google. Direct Google Calendar export is disabled. To add events to Google Calendar, import the downloaded file.

## Development and testing

| Command | Purpose |
| --- | --- |
| `npm run dev` | Watch the source and rebuild the extension in `dist/`. Reload the extension in `chrome://extensions` and reopen the popup to see changes. |
| `npm test` | Run the functional tests once with Vitest in the America/Toronto timezone. |
| `npm run test:watch` | Rerun affected tests as you edit. |

To try the extension without a uoZone account, enable **Allow access to file URLs** in the unpacked extension's Chrome details. Open the sample [class schedule](tests/fixtures/uottawa-class-schedule.html) or [exam schedule](tests/fixtures/uottawa-exam-schedule.html) from your local checkout, then open the popup.

For code changes, see the [project structure and conventions](AGENTS.md) and the [popup style guide](docs/popup-style-guide.md).
