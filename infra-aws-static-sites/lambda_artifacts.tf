# Shared bucket for immutable Lambda artifacts. Service code lives in its own repository.
resource "aws_s3_bucket" "lambda_artifacts" {
  bucket = "space-lambda-artifacts-917213086376-ap-northeast-2"
  tags   = merge(var.tags, { purpose = "lambda-artifacts" })
}
resource "aws_s3_bucket_public_access_block" "lambda_artifacts" {
  bucket                  = aws_s3_bucket.lambda_artifacts.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}
resource "aws_s3_bucket_versioning" "lambda_artifacts" {
  bucket = aws_s3_bucket.lambda_artifacts.id
  versioning_configuration { status = "Enabled" }
}
resource "aws_s3_bucket_server_side_encryption_configuration" "lambda_artifacts" {
  bucket = aws_s3_bucket.lambda_artifacts.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}
# Read by sns-triage-api. The name predates the removal of the image archive.
resource "aws_secretsmanager_secret" "image_annotator_clef" {
  name                    = "image-annotator/cloudflare-clef"
  description             = "Cloudflare Workers AI account and token for Clef image sorting"
  recovery_window_in_days = 7
}
