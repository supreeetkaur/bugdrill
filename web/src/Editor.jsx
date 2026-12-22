import { go } from '@codemirror/lang-go'
import { java } from '@codemirror/lang-java'
import { javascript } from '@codemirror/lang-javascript'
import { php } from '@codemirror/lang-php'
import { python } from '@codemirror/lang-python'
import { sql } from '@codemirror/lang-sql'
import { StreamLanguage } from '@codemirror/language'
import { ruby } from '@codemirror/legacy-modes/mode/ruby'
import CodeMirror, { Decoration, EditorView, StateField, WidgetType } from '@uiw/react-codemirror'
import { useMemo } from 'react'
import { languageOf } from './names'

const MODES = {
  python: python(),
  java: java(),
  go: go(),
  php: php(),
  ruby: StreamLanguage.define(ruby),
  react: javascript({ jsx: true, typescript: true }),
  javascript: javascript(),
  typescript: javascript({ typescript: true }),
  sql: sql(),
}

// The note that sits inside the code, under the lines it is about.
class Note extends WidgetType {
  constructor(point) {
    super()
    this.point = point
  }

  toDOM() {
    const note = document.createElement('div')
    note.className = 'note'
    const text = document.createElement('p')
    text.textContent = this.point.text
    note.append(text)
    if (this.point.more) {
      const button = document.createElement('button')
      button.className = 'more'
      button.textContent = 'Show me more'
      note.append(button)
    }
    return note
  }

  ignoreEvent() {
    return true // let the button work like a normal button
  }
}

// Lights up the lines and puts the note below them. It moves along when you type above it.
function pointAt(point, moved) {
  return StateField.define({
    create({ doc }) {
      const line = (number) => doc.line(Math.min(number + 1 + moved, doc.lines))
      const marks = []
      for (let number = point.first; number <= point.last; number++) {
        marks.push(Decoration.line({ class: 'lit' }).range(line(number).from))
      }
      marks.push(Decoration.widget({ widget: new Note(point), block: true, side: 1 }).range(line(point.last).to))
      return Decoration.set(marks, true)
    },
    update: (marks, change) => marks.map(change.changes),
    provide: (field) => EditorView.decorations.from(field),
  })
}

// If you added or removed lines above the place, it is a few lines further down or up now.
function howFarMoved(before, now, line) {
  const [old, current] = [before.split('\n'), now.split('\n')]
  const firstChange = old.findIndex((text, i) => text !== current[i])
  return firstChange !== -1 && firstChange < line ? current.length - old.length : 0
}

export default function Editor({ path, text, before, readOnly, point, onChange, onMore }) {
  const here = point?.path === path ? point : null

  // Build this only when the file or the note changes, not on every key you press.
  const extensions = useMemo(() => {
    const parts = [MODES[languageOf(path)] ?? [], EditorView.lineWrapping]
    if (here) parts.push(pointAt(here, howFarMoved(before, text, here.first)))
    return parts
  }, [path, here])

  function showPlace(view) {
    if (!here) return
    view.dom.closest('.code').scrollIntoView() // on a phone, the code is further down the page
    const { doc } = view.state
    const start = doc.line(Math.min(here.first + 1, doc.lines)).from
    view.dispatch({ effects: EditorView.scrollIntoView(start, { y: 'start', yMargin: 60 }) })
  }

  return (
    <div className="editor" onClick={(event) => event.target.closest('.more') && onMore()}>
      <CodeMirror
        key={`${path} ${here?.id}`}
        value={text}
        extensions={extensions}
        theme="light"
        height="100%"
        readOnly={readOnly}
        onChange={onChange}
        onCreateEditor={showPlace}
      />
    </div>
  )
}
