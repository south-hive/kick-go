export function group(id, initial, select) {
  const buttons = [...document.getElementById(id).children]
  function pick(index) {
    buttons.forEach((button, i) => {
      button.classList.toggle('on', i === index)
      button.setAttribute('aria-pressed', i === index)
    })
    select(index)
  }
  buttons.forEach((button, i) => button.onclick = () => pick(i))
  pick(initial)
  return pick
}
