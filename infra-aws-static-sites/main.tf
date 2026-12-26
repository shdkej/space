locals {
  site_registry = jsondecode(file("${path.module}/sites/registry.json"))
  app_sites = {
    for site in local.site_registry.sites : site.app => {
      external_aliases = try(site.external_aliases, [])
      domain_name      = site.domain_name
      bucket_name      = try(site.bucket_name, null)
      api_origins      = try(site.api_origins, [])
      spa_fallback     = try(site.spa_fallback, true)
      tags             = try(site.tags, {})
    } if contains(["aws-static-site", "s3 cloudfront"], try(site.hosting, "aws-static-site"))
  }
}

module "app_static_sites" {
  for_each = local.app_sites
  source   = "../modules/static-site-aws"

  providers = {
    aws           = aws
    aws.us_east_1 = aws.us_east_1
  }

  external_aliases  = each.value.external_aliases
  domain_name       = each.value.domain_name
  route53_zone_name = var.route53_zone_name
  bucket_name       = try(each.value.bucket_name, null)
  api_origins       = each.value.api_origins
  spa_fallback      = try(each.value.spa_fallback, true)
  tags = merge(
    var.tags,
    {
      app = each.key
    },
    try(each.value.tags, {})
  )
}
