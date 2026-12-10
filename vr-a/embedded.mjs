const params = new URLSearchParams(location.search);
const embedded = ['freeplay', 'multiplayer', 'campaign'].includes(params.get('embed')) && window.parent !== window;
if (embedded) {
 document.documentElement.dataset.embed = params.get('embed');
 const main = document.querySelector('main');
 const report = () => window.parent.postMessage({
  type: 'wuffbeat-kibble-size', height: Math.ceil(main.getBoundingClientRect().height + 2)
 }, location.origin);
 new ResizeObserver(report).observe(main);
 report();
}
if (params.get('mode') === 'multiplayer' && !embedded) {
 const back = document.querySelector('header .back');
 back.href = '../?view=multiplayer&mode=kibble-run';
 back.textContent = '← Back to WuffBeat Multiplayer';
}
