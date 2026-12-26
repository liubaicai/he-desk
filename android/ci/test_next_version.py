import unittest
from next_version import LAST_LOCAL_PATCH, next_patch


def release(tag, **kwargs):
    return dict({'tag_name': tag, 'draft': False, 'prerelease': False}, **kwargs)


class VersionTests(unittest.TestCase):
    def test_upgrade_from_signed_lan_builds(self):
        for published, expected in [(10, 13), (12, 13), (13, 14)]:
            pages = [[release(f'android-v1.0.{published}')]]
            self.assertEqual(next_patch(pages, '9', last_local_patch=LAST_LOCAL_PATCH), expected)

    def test_first_release_upgrades_bootstrap(self):
        self.assertEqual(next_patch([[]], '1'), 1)

    def test_numeric_order_across_pages(self):
        pages = [[release('android-v1.0.9')], [release('android-v1.0.12'), release('android-v1.0.3')]]
        self.assertEqual(next_patch(pages, '7'), 13)

    def test_no_bump_for_incomplete_or_other_releases(self):
        page = [release('android-v1.0.8', draft=True), release('android-v1.0.11', prerelease=True),
                release('web-v1.0.99'), release('android-v1.0.7'), release('android-v1.0.09')]
        self.assertEqual(next_patch([page], '7'), 8)

    def test_rerun_is_idempotent(self):
        pages = [[release('android-v1.0.1', body='<!-- whale-android-run:123 -->')]]
        self.assertIsNone(next_patch(pages, '123'))
        self.assertEqual(next_patch(pages, '124'), 2)

    def test_android_version_limit(self):
        with self.assertRaises(ValueError):
            next_patch([[release('android-v1.0.2099999999')]], '5')
