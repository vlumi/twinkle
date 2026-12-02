import { sourceColumn } from './map/column.ts'
import { LineMap } from './map/LineMap.tsx'
import { Scenarios } from './scenarios/Scenarios.tsx'
import { Sources } from './twin/Sources.tsx'
import { Toolbar } from './twin/Toolbar.tsx'
import { TwinStatus } from './twin/TwinStatus.tsx'
import { useTwin } from './twin/useTwin.ts'
import { WhatIf } from './whatif/WhatIf.tsx'

export default function App() {
  const twin = useTwin()
  return (
    <main>
      <header>
        <h1>twinkle</h1>
        <p>A small digital twin of a production line</p>
      </header>
      <Toolbar twin={twin} />
      {twin.problem && <p role="alert">{twin.problem}</p>}
      <LineMap model={twin.line} columns={twin.columns.map(sourceColumn)} />
      <Sources reports={[twin.simulated, ...(twin.measured ? [twin.measured] : [])]} />
      <TwinStatus line={twin.line} validation={twin.validation} />
      <WhatIf twin={twin} />
      <Scenarios twin={twin} />
    </main>
  )
}
