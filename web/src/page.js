// Draws a React component and uses it like a person would: it types in the boxes and presses the buttons.
import { parseHTML } from 'linkedom'

let ready

// A worker has no page. linkedom gives us a pretend one, and React must see it before it starts.
export function loadReact() {
  ready ??= (async () => {
    const { document } = parseHTML('<html><body></body></html>')
    document.oninput = null // tells React that this page can report typing
    // Without a type, an <input> is for text. linkedom forgets that, and then React does not see the typing.
    Object.defineProperty(Object.getPrototypeOf(document.createElement('input')), 'type', {
      get() {
        return this.getAttribute('type') ?? 'text'
      },
      set(type) {
        this.setAttribute('type', type)
      },
    })
    globalThis.document = document
    globalThis.window ??= globalThis
    const [react, dom, client, jsx] = await Promise.all([
      import('react'),
      import('react-dom'),
      import('react-dom/client'),
      import('react/jsx-runtime'),
    ])
    return { react: react.default, dom: dom.default, client: client.default, jsx: jsx.default }
  })()
  return ready
}

const INLINE = ['a', 'b', 'em', 'i', 'span', 'strong', 'small', 'label']

// What a person would see, as one line of text. A button looks like [Add].
function read(node) {
  if (node.nodeType === 3) return node.textContent
  if (node.nodeType !== 1) return ''
  if (['input', 'textarea', 'select'].includes(node.localName)) {
    if (isTick(node)) return node.checked ? ' [x] ' : ' [ ] '
    return ` [${node.value}] `
  }
  const inside = [...node.childNodes].map(read).join('')
  if (node.localName === 'button') return ` [${inside.trim()}${node.disabled ? ', off' : ''}] `
  return INLINE.includes(node.localName) ? inside : ` ${inside} `
}

const isTick = (input) => ['checkbox', 'radio'].includes(input.type)

export async function usePage(element, print, settle) {
  const { dom, client } = await loadReact()
  const place = document.createElement('main')
  document.body.replaceChildren(place)

  let problem = null
  globalThis.reportError = (error) => (problem ??= error) // React tells us here when a button fails
  const root = client.createRoot(place, { onUncaughtError: (error) => (problem ??= error) })

  // Do one thing, wait until React is done, and write down what the page shows.
  async function step(name, action) {
    dom.flushSync(action)
    await settle()
    if (problem) throw problem
    print(`${name}: ${read(place).replace(/\s+/g, ' ').trim()}`)
  }
  const send = (node, type) =>
    node.dispatchEvent(new document.defaultView.Event(type, { bubbles: true, cancelable: true }))

  await step('At the start', () => root.render(element))

  let boxes = 0
  for (const input of place.querySelectorAll('input, textarea, select')) {
    if (input.disabled) continue
    if (input.localName === 'select') {
      await step('After choosing the last one', () => {
        ;[...input.querySelectorAll('option')].forEach((one, i, all) => (one.selected = i === all.length - 1))
        send(input, 'change')
      })
      continue
    }
    if (isTick(input)) {
      await step(`After ticking box ${++boxes}`, () => {
        input.checked = !input.checked
        send(input, 'click')
      })
      continue
    }
    const text = input.type === 'number' ? '3' : 'tea'
    await step(`After typing ${text}`, () => {
      // React watches `value`. Use the original way to set it, so React sees that something changed.
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value').set.call(input, text)
      send(input, 'input')
    })
  }

  // Press every button once. New buttons can appear on the way.
  const pressed = []
  while (pressed.length < 10) {
    const names = []
    const button = [...place.querySelectorAll('button')].find((one) => {
      const name = one.getAttribute('aria-label') ?? read(one).trim()
      const again = names.filter((other) => other === name).length
      names.push(name)
      one.fullName = again ? `${name} number ${again + 1}` : name
      return !one.disabled && !pressed.includes(one.fullName)
    })
    if (!button) break
    pressed.push(button.fullName)
    await step(`After pressing ${button.fullName.replace(/[[\]]/g, '')}`, () => {
      send(button, 'click')
      const form = button.closest('form')
      if (form && button.getAttribute('type') !== 'button') send(form, 'submit')
    })
  }
  root.unmount()
}
