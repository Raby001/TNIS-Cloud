# Lambda Plan

- **Team:** 7
- **Project name:** Telecom Network Inventory System (TNIS)
- **Team repository URL:** https://github.com/Raby001/TNIS-Cloud.git
- **Lab session date:** 10 December 2026
- **Members present:** All
- **Report written by:** HAN Raby

---

## 1. Our app and where Lambda fits

The Telecommunication Network Inventory System (TNIS) is an internal inventory management application designed to manage telecommunications infrastructure assets, sites, locations, and network connectivity. For this prototype, we implemented an S3-triggered Lambda function that validates uploaded asset image filenames and sizes and routes them to accepted or rejected S3 prefixes.

## 2. Event inventory

| # | When this happens (event) | Event source | Function name | What the function does | Result goes to | Now / Later |
|---|---|---|---|---|---|---|
| 1 | A user uploads an asset photo | S3 `ObjectCreated` in `incoming/asset-images/` | `team7-check-image` | Checks file extension and size, then routes the file to the accepted or rejected location | `photos/asset-images/` or `rejected/asset-images/` | Now |
| 2 | A user uploads an asset type icon | S3 `ObjectCreated` in `incoming/asset-icons/` | `team7-check-icon` | Validates icon format and dimensions | `processed/asset-icons/` or `rejected/asset-icons/` | Later |
| 3 | A user uploads a site attachment | S3 `ObjectCreated` in `incoming/site-attachments/` | `team7-check-attachment` | Checks file type and size and routes the attachment accordingly | `processed/site-attachments/` or `rejected/site-attachments/` | Later |
| 4 | An asset photo is deleted | S3 `ObjectRemoved` for the original asset photo | `team7-clean-image` | Removes the corresponding generated thumbnail | `processed/asset-images/` | Later |

The first event is the prototype selected for implementation. The other events are proposed future improvements and have not been implemented as part of this prototype.

## 3. The first function we will build

| Item | Our answer |
|---|---|
| Function name | `team7-check-image` |
| User story it serves | As a TNIS user, I want uploaded asset images to be checked automatically so that unsupported or oversized files can be rejected and valid images can be stored in the accepted location. |
| Trigger | Bucket: `team7-uploads-646805101381` · Event type: `ObjectCreated` · Prefix filter: `incoming/asset-images/` · Suffix filter: None |
| What it reads from the event | The S3 bucket name and object key from the S3 event record. |
| What it does, step by step | 1. Reads the uploaded object's bucket and key. 2. Checks the object exists and retrieves its size. 3. Validates that the filename extension is JPG, JPEG, or PNG and that the file is no larger than 5 MB. 4. Copies valid files to `photos/asset-images/` and invalid files to `rejected/asset-images/`. 5. Deletes the original object from the incoming prefix. 6. Logs the processing result. |
| What it writes, and where | Copies the object to `photos/asset-images/` if accepted or `rejected/asset-images/` if rejected, then deletes the original from `incoming/asset-images/`. |
| Runtime | Python 3.12 |
| Execution role | `LabRole` |
| Memory and timeout | 128 MB and 10 seconds. This is sufficient for the prototype because it checks object metadata and copies files in S3 without loading the entire image into memory. |
| What it writes to CloudWatch Logs | A log line showing whether the file was accepted or rejected, its size, source key, and destination key. |
| What happens if it fails | If an S3 operation fails, the Lambda invocation reports an error. S3 notifications can be delivered more than once, so the function should be designed to tolerate duplicate events. |

### Loop check

- Does it write into the bucket that triggers it? **Yes.**
- What stops its own output from triggering it again? The S3 notification uses the prefix filter `incoming/asset-images/`, while the Lambda writes output to `photos/asset-images/` or `rejected/asset-images/`. These output prefixes do not match the trigger filter, preventing recursive invocation from its own output.

## 4. Event flow

The event flow is illustrated in `images/01-event-flow.png`.

The user uploads a file to the incoming S3 prefix. S3 emits an object-created event, which invokes `team7-check-image`. Lambda checks the extension and size, routes the file to either the accepted or rejected prefix, removes the incoming copy, and logs the result in CloudWatch.

![Event flow for the first function](images/01-event-flow.png)

## 5. Test plan

| # | What we do | What we expect to see |
|---|---|---|
| 1 | Upload a JPG or PNG under 5 MB to `incoming/asset-images/` | The file is copied to `photos/asset-images/`, removed from the incoming prefix, and an accepted log entry appears in CloudWatch. |
| 2 | Upload a PDF to `incoming/asset-images/` | The file is copied to `rejected/asset-images/`, removed from the incoming prefix, and a rejected log entry appears in CloudWatch. |
| 3 | Upload a JPG larger than 5 MB to `incoming/asset-images/` | The file is routed to `rejected/asset-images/` and a rejected log entry appears. |
| 4 | Upload a file outside `incoming/asset-images/` | The S3 notification filter does not invoke this Lambda function. |

## 6. Evidence

The following screenshots demonstrate the AWS prototype configuration and execution:

![S3 bucket and folder prefixes](images/02-s3-bucket.png)

![Lambda function overview](images/03-lambda-function.png)

![S3 event trigger configuration](images/04-s3-trigger.png)

![Successful upload of a valid image](images/05-valid-upload.png)

![Rejected upload of an invalid image](images/06-invalid-upload.png)

![CloudWatch Logs showing Lambda execution](images/07-cloudwatch-logs.png)

These screenshots provide evidence of the S3 bucket configuration, Lambda function, event trigger, image validation and routing results, and execution logs.
## 7. Who did what

| Member | Part of the work today |
|---|---|
| CHEA Chanminea | TNIS analysis, event inventory |
| HAN Raby | Lambda function design and implementation, report coordination |
| HENG Oulong | AWS S3 configuration and trigger setup |
| HUN Lyhorng | Testing and evidence screenshots |
| LO Bunleang | Event-flow diagram and report review |


## 8. Questions

### 1. Why is the work of your first function better done by a Lambda function than by the code on your EC2 web server?

Lambda performs the validation asynchronously after the file is uploaded, so the web server does not need to spend resources processing every uploaded file. It can scale automatically with incoming events and requires no continuously running background worker. This separates file-processing responsibilities from the main TNIS application.

### 2. Choose one event from your table that would not suit Lambda, or that you marked Later. Why not, or what is missing?

The asset photo deletion and thumbnail-cleanup event is marked Later because TNIS does not currently have an implemented S3-based thumbnail-processing workflow in this prototype. Before implementing it, the application would need to store original images and generated thumbnails in a consistent S3 key structure and reliably identify the corresponding thumbnail to remove.

### 3. Fifty users upload a file in the same minute. What does Lambda do, and what would your EC2 web server have to do to handle the same work itself?

Lambda can create concurrent executions to process multiple S3 events, subject to account concurrency limits and service scaling behavior. The EC2 application would need to handle the processing workload itself or manage a background worker system, including sufficient CPU, memory, queueing, and concurrency. Lambda reduces the need to provision a continuously running worker for this task.

