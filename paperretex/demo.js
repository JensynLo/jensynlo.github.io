const byId = id => document.getElementById(id);
const page = byId('page');
const options = document.querySelectorAll('[data-mode]');
let mode = 'chinese';

function showPage() {
  byId('original').src = 'sample/original-' + page.value + '.jpg';
  byId('result').src = 'sample/' + mode + '-' + page.value + '.jpg';
  for (const option of options) {
    const selected = option.dataset.mode === mode;
    option.setAttribute('aria-pressed', selected);
    if (selected) byId('caption').textContent = option.textContent;
  }
}
page.onchange = showPage;
for (const option of options) {
  option.onclick = () => {
    mode = option.dataset.mode;
    showPage();
  };
}
showPage();

const preview = document.querySelector('dialog');
for (const sheet of document.querySelectorAll('.sheet')) {
  sheet.onclick = () => {
    const image = sheet.querySelector('img');
    const full = preview.querySelector('img');
    full.src = image.src;
    full.alt = image.alt;
    preview.showModal();
    preview.scrollTo(0, 0);
  };
}
preview.onclick = event => {
  if (event.target === preview) preview.close();
};
