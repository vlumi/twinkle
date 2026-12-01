import { nominalMapNumbers } from '../core/map/numbers.ts'
import { sampleLine } from '../core/model/sample.ts'
import { LineMap } from './map/LineMap.tsx'

const line = sampleLine()

export default function App() {
  return (
    <main>
      <header>
        <h1>twinkle</h1>
        <p>{line.name}</p>
      </header>
      <LineMap model={line} columns={[nominalMapNumbers(line)]} />
    </main>
  )
}
