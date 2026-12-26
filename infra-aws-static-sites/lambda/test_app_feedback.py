"""Run with: python3 -m unittest discover -s lambda -p 'test_*.py'"""
import importlib.util
import json
import os
import sys
import unittest
from unittest.mock import MagicMock, patch


class FeedbackTests(unittest.TestCase):
    def test_feedback_is_stored_and_sent_to_the_owner(self):
        clients = {"s3": MagicMock(), "ses": MagicMock()}
        boto3 = MagicMock()
        boto3.client.side_effect = lambda name, *args, **kwargs: clients[name]
        env = {
            "FEEDBACK_BUCKET": "example-feedback",
            "FEEDBACK_RECIPIENT_EMAIL": "owner@example.org",
            "FEEDBACK_SENDER_EMAIL": "sender@example.org",
            "ALLOWED_ORIGINS": "https://virtue.minimalcollector.com",
        }
        with patch.dict(os.environ, env), patch.dict(sys.modules, {"boto3": boto3}):
            path = os.path.join(os.path.dirname(__file__), "app_feedback.py")
            spec = importlib.util.spec_from_file_location("feedback_under_test", path)
            module = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(module)
            response = module.handler({
                "headers": {"origin": "https://virtue.minimalcollector.com"},
                "requestContext": {"http": {"method": "POST"}},
                "body": json.dumps({"appId": "virtue", "type": "feedback", "message": "Usefully detailed feedback"}),
            }, None)
        self.assertEqual(response["statusCode"], 200)
        keys = [call.kwargs["Key"] for call in clients["s3"].put_object.call_args_list]
        self.assertEqual(len(keys), 2)
        self.assertTrue(all(key.startswith("feedback/virtue/") for key in keys))
        self.assertEqual({key.rsplit(".", 1)[1] for key in keys}, {"json", "csv"})
        self.assertEqual(len(clients["ses"].method_calls), 1)


if __name__ == "__main__":
    unittest.main()
