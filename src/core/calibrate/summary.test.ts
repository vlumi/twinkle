import { expect, it } from 'vitest'
import { sampleLine } from '../model/sample.ts'
import { summarizeCalibration } from './summary.ts'

it('lists each difference under its process, with the change and what it rests on', () => {
  const nominal = sampleLine()
  const text = summarizeCalibration(
    {
      model: nominal,
      differences: [
        { where: 'welding', parameter: 'stock', nominal: 30, calibrated: 36, samples: 2 },
        { where: 'welding', parameter: 'cycle time', nominal: 46, calibrated: 45.4, samples: 900 },
        { where: 'welding', parameter: 'time to repair', nominal: 240, calibrated: 240, samples: 0 },
        { where: 'customer', parameter: 'stock', nominal: 0, calibrated: 4, samples: 2 },
      ],
    },
    nominal,
  )

  expect(text.split('\n')).toEqual([
    '                                nominal  calibrated    change  samples',
    'Welding         stock                30          36   +20.0 %        2',
    '                cycle time         46 s      45.4 s    -1.3 %      900',
    '                time to repair    4 min       4 min  not seen        0',
    'Finished goods  stock                 0           4       new        2',
  ])
})
