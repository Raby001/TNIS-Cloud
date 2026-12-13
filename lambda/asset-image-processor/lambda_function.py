import urllib.parse
import boto3
from botocore.exceptions import ClientError

s3 = boto3.client("s3")

ALLOWED_EXTENSIONS = (".jpg", ".jpeg", ".png")
MAX_BYTES = 5 * 1024 * 1024

INPUT_PREFIX = "incoming/asset-images/"
PHOTO_PREFIX = "photos/asset-images/"
REJECTED_PREFIX = "rejected/asset-images/"


def lambda_handler(event, context):
    for record in event.get("Records", []):
        bucket = record["s3"]["bucket"]["name"]
        key = urllib.parse.unquote_plus(
            record["s3"]["object"]["key"]
        )

        if not key.startswith(INPUT_PREFIX):
            print(f"Skipped unexpected key: {key}")
            continue

        relative_name = key[len(INPUT_PREFIX):]

        if not relative_name:
            print("Skipped empty filename")
            continue

        try:
            response = s3.head_object(
                Bucket=bucket,
                Key=key
            )
            size = response["ContentLength"]

        except ClientError:
            print(f"Already handled or missing: {key}")
            continue

        valid_extension = relative_name.lower().endswith(
            ALLOWED_EXTENSIONS
        )

        accepted = valid_extension and size <= MAX_BYTES

        destination = (
            PHOTO_PREFIX if accepted else REJECTED_PREFIX
        ) + relative_name

        s3.copy_object(
            Bucket=bucket,
            Key=destination,
            CopySource={
                "Bucket": bucket,
                "Key": key
            }
        )

        s3.delete_object(
            Bucket=bucket,
            Key=key
        )

        status = "accepted" if accepted else "rejected"

        print(
            f"{status} {key} ({size} bytes) -> {destination}"
        )

    return {"statusCode": 200}
