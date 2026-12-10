import {test} from 'node:test';
import assert from 'node:assert/strict';
import {settingsModeMarkup} from './settings-mode-tabs.mjs';

for (const category of ['controls','customization','speed']) {
  test(category + ' has separately labelled mode panels', () => {
    const html = settingsModeMarkup(category,'<p>Existing preferences</p>');
    for (const id of category==='controls'?['mania','hero']:['mania','hero','vr']) {
      const panel = 'settings-mode-' + category + '-' + id;
      assert.ok(html.includes('aria-controls="' + panel + '"'));
      assert.ok(html.includes('role="tabpanel" aria-labelledby="' + panel + '-tab"'));
    }
    assert.equal((html.match(/aria-selected="true"/g) ?? []).length,1);
    assert.ok(html.includes('<p>Existing preferences</p>'));
  });
}
test('controls always embed guitar bindings and omit the VR mode', () => {
  for (const canNavigate of [false,true]) {
    const html=settingsModeMarkup('controls','',{canNavigate});
    assert.match(html,/data-guitar-binding-editor/);
    assert.doesNotMatch(html,/<a |WuffbeatVR/);
  }
});
test('timing has independent inline speed surfaces', () => {
  const html=settingsModeMarkup('speed','');
  assert.match(html,/data-mode-speed="hero"/);
  assert.match(html,/data-mode-speed="vr"/);
  assert.doesNotMatch(html,/<a /);
});
test('customization renders settings in place, never as navigation', () => {
  const html=settingsModeMarkup('customization','');
  for(const marker of ['hero-view','preview-frets','hero-surface','vr-dog','vr-gates','vr-haptics'])assert.match(html,new RegExp('data-'+marker));
  assert.doesNotMatch(html,/<a |Return to the menu/);
});
