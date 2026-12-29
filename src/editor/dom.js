

const $ = id => document.getElementById(id);
const all = q => [...document.querySelectorAll(q)],
  on = (id, fn) => $(id).onclick = fn;
function saveBlob(data, name, type) {
  let link = document.createElement('a'),
    url = URL.createObjectURL(new Blob([data], {
      type
    }));
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}
function fillList(id, items, val) {
  let el = $(id);
  el.replaceChildren();
  for (let [k, l] of Object.entries(items)) el.append(new Option(l, k));
  el.value = val;
}
function uiButton(name, op, box, style = 'tiny') {
  let b = document.createElement('button');
  b.className = style;
  b.textContent = name;
  b.onclick = op;
  box.append(b);
  return b;
}

export { $, on, all, fillList, uiButton, saveBlob };
