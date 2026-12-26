variable "aws_region" {
  description = "Region for the S3 origin bucket."
  type        = string
  default     = "ap-northeast-2"
}

variable "route53_zone_name" {
  description = "Route53 hosted zone name."
  type        = string
  default     = "aws.shdkej.com"
}

variable "tags" {
  description = "Common tags."
  type        = map(string)
  default = {
    project = "space"
    stack   = "aws-static-sites"
  }
}

variable "app_feedback_sender_email" {
  description = "Verified SES sender email for app feedback notifications."
  type        = string
}

variable "app_feedback_recipient_email" {
  description = "Email address that receives app feedback notifications."
  type        = string
}

variable "policycock_signup_owner_email" {
  description = "Private operator mailbox for confirmed Policycock launch registrations."
  type        = string
  sensitive   = true
  default     = ""
}

variable "policycock_signup_enabled" {
  description = "Enable only after signup delivery and deletion have been verified."
  type        = bool
  default     = false
}

variable "app_feedback_allowed_origins" {
  description = "Allowed browser origins for the shared app feedback Lambda Function URL."
  type        = list(string)
  default = [
    "https://virtue.aws.shdkej.com",
    "https://policycock.aws.shdkej.com",
    "http://localhost:3000",
    "https://korea.minimalcollector.com",
    "https://virtue.minimalcollector.com",
  ]
}

variable "image_annotator_image_list_url" {
  type    = string
  default = "https://upload.shdkej.com/list"
}

variable "image_annotator_image_admin_token" {
  type      = string
  sensitive = true
  default   = ""
}

variable "image_annotator_supabase_url" {
  type      = string
  sensitive = true
  default   = ""
}

variable "image_annotator_supabase_service_role_key" {
  type      = string
  sensitive = true
  default   = ""
}

variable "image_annotator_proxy_token" {
  description = "Server-to-server token accepted by the image classification endpoint."
  type        = string
  sensitive   = true
  default     = ""
}

variable "image_annotator_public_image_base_url" {
  type    = string
  default = "https://img.shdkej.com"
}

variable "image_annotator_allowed_origins" {
  type    = list(string)
  default = ["https://images.aws.shdkej.com", "http://localhost:8080"]
}
