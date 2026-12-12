# Lambda Plan

- **Team: 7**
- **Project name: Telecom Network Inventory System (TNIS)**
- **Team repository URL: https://github.com/Raby001/TNIS-Cloud.git**
- **Lab session date: 10 December 2026**
- **Members present: All**
- **Report written by: HAN Raby**

---

## 1. Our app and where Lambda fits

The Telecommunication Network Inventory System (TNIS) is an internal inventory management application designed to manage telecommunications infrastructure assets, sites, locations, and network connectivity. The backend currently supports asset image uploads and site attachments, storing uploaded files locally and maintaining their metadata in PostgreSQL. AWS Lambda could be introduced to handle asynchronous file-processing tasks after uploads are stored in Amazon S3, such as validating images, generating thumbnails, and processing site documents, without making the web server perform all background processing synchronously.

## 2. Event inventory

| # | When ___ happens (the event) | Event source (service and event type) | Function name | Then ___ (what the function does) | Result goes to | Now / Later |
|---|---|---|---|---|---|---|
| 1 | A user uploads an asset photo | S3 `ObjectCreated:Put` in `incoming/asset-images/` | `team3-check-image` | Validates the image and generates a thumbnail | S3 `processed/asset-images/` | Now |
| 2 | A user uploads an asset type icon | S3 `ObjectCreated:Put` in `incoming/asset-icons/` | `team3-check-icon` | Validates the icon format and dimensions | S3 `processed/asset-icons/` | Now |
| 3 | A user uploads a site attachment | S3 `ObjectCreated:Put` in `incoming/site-attachments/` | `team3-check-attachment` | Checks the file type and size and marks it as accepted or rejected | S3 `processed/site-attachments/` or `rejected/` | Now |
| 4 | An asset photo is deleted | S3 `ObjectRemoved:Delete` in `asset-images/originals/` | `team3-clean-image` | Deletes the corresponding generated thumbnail | S3 `processed/asset-images/` | Now |

## 3. The first function we will build

| Item | Our answer |
|---|---|
| Function name | |
| User story it serves | |
| Trigger | Bucket: ___ · Event type: ___ · Prefix filter: ___ · Suffix filter: ___ |
| What it reads from the event | for example the bucket name and the object key (`event['Records'][0]['s3']`) |
| What it does, step by step | 1. ___ 2. ___ 3. ___ |
| What it writes, and where | |
| Runtime | Python 3.12 |
| Execution role | `LabRole` |
| Memory and timeout | ___ MB, ___ seconds (and why that is enough) |
| What it writes to CloudWatch Logs | the line that proves it ran, for example `recorded incoming/cat.jpg (52 KB)` |
| What happens if it fails | |

### Loop check

In Lab 6 the function wrote into the same bucket that started it, and only the `PUT` trigger kept it from starting itself again. Answer for your function:

- Does it write into the bucket that triggers it? **Yes / No**
- If yes, what stops its own output from starting it again? (a different bucket, a prefix filter such as `incoming/` with output in `done/`, or only the `PUT` event type)

## 4. Event flow

Draw the flow from the user's action to the final result: the user, the service where the event happens, the function, and where the result lands. Hand-drawn and photographed is fine.

![Event flow for the first function](images/01-event-flow.png)

## 5. Test plan

| # | What we do | What we expect to see |
|---|---|---|
| 1 | Upload `test.jpg` to `incoming/` | A new row in the table with the file's name and size, and one log line in CloudWatch |
| 2 | Upload a file the function should ignore (wrong type, or wrong folder) | The function does not run, or logs that it skipped the file |
| 3 | | |

## 6. Evidence

![The function's overview showing its S3 trigger](images/02-trigger.png)

![CloudWatch Logs showing one run of the function](images/03-log.png)

## 7. Who did what

| Member | Part of the work today |
|---|---|
| | |
| | |
| | |
| | |

## 8. Questions

Answer in two to four sentences each, about your own app.

1. Why is the work of your first function better done by a Lambda function than by the code on your EC2 web server?
2. Choose one event from your table that would **not** suit Lambda, or that you marked Later. Why not, or what is missing?
3. Fifty users upload a file in the same minute. What does Lambda do, and what would your EC2 web server have to do to handle the same work itself?

---

## Before the leader sends

- [ ] Every name follows the naming rules above.
- [ ] The event inventory has at least four rows from at least two user stories.
- [ ] Section 3 is complete, including the loop check.
- [ ] Every picture shows in the Workspace tab of the course website.
- [ ] The pull request is merged into `main`.
- [ ] The Lab 6 resources are deleted, and any prototype function and bucket are either deleted or named by the rules above.