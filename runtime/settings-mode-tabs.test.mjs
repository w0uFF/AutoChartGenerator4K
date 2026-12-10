import {test} from 'node:test';
import assert from 'node:assert/strict';
import {settingsModeMarkup} from './settings-mode-tabs.mjs';

for (const category of ['controls','customization']) {
  test(category + ' has three separately labelled mode panels', () => {
    const html = settingsModeMarkup(category,'<p>Existing preferences</p>');
    for (const id of ['mania','hero','vr']) {
      const panel = 'settings-mode-' + category + '-' + id;
      assert.ok(html.includes('aria-controls="' + panel + '"'));
      assert.ok(html.includes('role="tabpanel" aria-labelledby="' + panel + '-tab"'));
    }
    assert.equal((html.match(/aria-selected="true"/g) ?? []).length,1);
    assert.ok(html.includes('<p>Existing preferences</p>'));
    assert.match(html,/href="wuffhero\/\?settings=(controls|highway)"/);
    assert.match(html,/href="vr-a\/#(calibration-settings|dog)"/);
  });
  test(category + ' cannot navigate to another mode during a game', () => {
    const html = settingsModeMarkup(category,'',{canNavigate:false});
    assert.doesNotMatch(html,/<a /);
    assert.match(html,/Return to the menu/);
  });
}
