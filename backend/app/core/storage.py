import asyncio
from typing import Any

import boto3
from botocore.exceptions import BotoCoreError, ClientError

from app.core.config import settings


class S3StorageService:
    def __init__(self) -> None:
        self.endpoint_url = settings.S3_ENDPOINT_URL
        self.access_key = settings.S3_ACCESS_KEY
        self.secret_key = settings.S3_SECRET_KEY
        self.region = settings.S3_REGION
        self.media_bucket = settings.S3_BUCKET_MEDIA
        self.docs_bucket = settings.S3_BUCKET_DOCS

    def get_client(self) -> Any:
        return boto3.client(
            "s3",
            endpoint_url=self.endpoint_url,
            aws_access_key_id=self.access_key,
            aws_secret_access_key=self.secret_key,
            region_name=self.region,
        )

    def get_bucket_name(self, bucket_type: str = "media") -> str:
        return self.docs_bucket if bucket_type == "docs" else self.media_bucket

    def get_public_url(self, object_key: str, bucket_type: str = "media") -> str:
        bucket = self.get_bucket_name(bucket_type)
        if settings.S3_PUBLIC_URL_BASE:
            return f"{settings.S3_PUBLIC_URL_BASE.rstrip('/')}/{object_key.lstrip('/')}"
        return f"{self.endpoint_url.rstrip('/')}/{bucket}/{object_key.lstrip('/')}"

    async def generate_presigned_upload_url(
        self,
        object_key: str | None = None,
        content_type: str = "image/jpeg",
        bucket_type: str = "media",
        expires_in: int = 900,
        *,
        key: str | None = None,
        bucket: str | None = None,
    ) -> dict[str, Any]:
        resolved_key = object_key or key or ""
        resolved_bucket = bucket or self.get_bucket_name(bucket_type)

        def _sign() -> str:
            s3 = self.get_client()
            return str(
                s3.generate_presigned_url(
                    ClientMethod="put_object",
                    Params={
                        "Bucket": resolved_bucket,
                        "Key": resolved_key,
                        "ContentType": content_type,
                    },
                    ExpiresIn=expires_in,
                )
            )

        url = await asyncio.to_thread(_sign)
        pub_url = self.get_public_url(resolved_key, bucket_type)
        return {
            "url": url,
            "upload_url": url,
            "bucket": resolved_bucket,
            "key": resolved_key,
            "public_url": pub_url,
            "expires_in": expires_in,
        }

    async def generate_presigned_download_url(
        self,
        object_key: str,
        bucket_type: str = "docs",
        expires_in: int = 3600,
    ) -> str:
        bucket = self.get_bucket_name(bucket_type)

        def _sign() -> str:
            s3 = self.get_client()
            return str(
                s3.generate_presigned_url(
                    ClientMethod="get_object",
                    Params={"Bucket": bucket, "Key": object_key},
                    ExpiresIn=expires_in,
                )
            )

        return await asyncio.to_thread(_sign)

    async def download_bytes(self, object_key: str, bucket_type: str = "media") -> bytes:
        bucket = self.get_bucket_name(bucket_type)

        def _download() -> bytes:
            s3 = self.get_client()
            response = s3.get_object(Bucket=bucket, Key=object_key)
            return bytes(response["Body"].read())

        return await asyncio.to_thread(_download)

    async def upload_bytes(
        self,
        object_key: str,
        data: bytes,
        content_type: str = "application/octet-stream",
        bucket_type: str = "media",
    ) -> str:
        bucket = self.get_bucket_name(bucket_type)

        def _upload() -> None:
            s3 = self.get_client()
            s3.put_object(
                Bucket=bucket,
                Key=object_key,
                Body=data,
                ContentType=content_type,
            )

        await asyncio.to_thread(_upload)
        return self.get_public_url(object_key, bucket_type)

    async def delete_object(self, object_key: str, bucket_type: str = "media") -> bool:
        bucket = self.get_bucket_name(bucket_type)

        def _delete() -> bool:
            try:
                s3 = self.get_client()
                s3.delete_object(Bucket=bucket, Key=object_key)
                return True
            except (BotoCoreError, ClientError, OSError):
                return False

        return await asyncio.to_thread(_delete)


storage = S3StorageService()
storage_service = storage
