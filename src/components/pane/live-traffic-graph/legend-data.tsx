import { LegendData } from '../../common/legend';
import { LatenessBadge } from './lateness-badge';
import { StalenessDashes } from './staleness-dashes';
import {
  COUNTDOWN_CLASS,
  PILL_APPROACHING_CLASS,
  PILL_SHAPE_CLASS,
  PILL_VEHICLE_CLASS,
  STOP_NAME_CLASS,
  STOP_NAME_FAVOURITE_CLASS,
  VehicleTriangle,
} from './index.tsx';

/**
 * What the schematic's symbols mean.
 *
 * Every row draws the **real** component or the real classes, never a copy of their markup — a legend that
 * reproduces what it describes is wrong the first time either is touched, and this view has accumulated
 * enough private vocabulary that a stale legend would be worse than none.
 *
 * The caveats are in `LEGEND_CAVEATS` below rather than here, because the honest limits of the drawing are
 * not symbols and the hard half of explaining this view.
 */
export const vehicleSymbols: LegendData[] = [
  {
    symbol: <VehicleTriangle down={true} />,
    legend: <div>Fordon på väg nedåt i listan</div>,
  },
  {
    symbol: <VehicleTriangle down={false} />,
    legend: <div>Fordon på väg uppåt i listan</div>,
  },
  {
    symbol: <span className={`${PILL_SHAPE_CLASS} ${PILL_VEHICLE_CLASS}`}>Västerhaninge</span>,
    legend: <div>Fordonets slutstation. Kortvända turer visar sin egen ände, inte linjens.</div>,
  },
  {
    symbol: (
      <span className={`${PILL_SHAPE_CLASS} ${PILL_VEHICLE_CLASS} inline-flex items-center gap-1`}>
        Västerhaninge<LatenessBadge minutes={4} />
      </span>
    ),
    legend: <div>3–9 minuter sen</div>,
  },
  {
    symbol: (
      <span className={`${PILL_SHAPE_CLASS} ${PILL_VEHICLE_CLASS} inline-flex items-center gap-1`}>
        Västerhaninge<LatenessBadge minutes={12} />
      </span>
    ),
    legend: <div>10 minuter sen eller mer</div>,
  },
  {
    symbol: (
      <span className={`${PILL_SHAPE_CLASS} ${PILL_VEHICLE_CLASS} inline-flex flex-col`}>
        <span>Västerhaninge</span>
        <StalenessDashes count={2} />
      </span>
    ),
    legend: (
      <div>
        Positionen är två minuter gammal — ett streck per minut, som mest tre. Fordon som står vid en
        hållplats får inga streck, och bussar hinner sällan få några alls.
      </div>
    ),
  },
  {
    symbol: <span className={`${PILL_SHAPE_CLASS} ${PILL_APPROACHING_CLASS}`}>+2 på väg</span>,
    legend: <div>Fordon på väg in i vyn, bortom den utritade sträckan</div>,
  },
];

export const chainSymbols: LegendData[] = [
  {
    symbol: <span className="text-sm leading-none text-gray-400">⋮</span>,
    legend: <div>Linjen fortsätter utanför vyn</div>,
  },
  {
    symbol: <span className={`${STOP_NAME_CLASS} ${STOP_NAME_FAVOURITE_CLASS}`}>Kungsängen</span>,
    legend: <div>Favorithållplats. Tryck på ett namn för att markera eller avmarkera.</div>,
  },
  {
    symbol: <span className={COUNTDOWN_CLASS}>4 min</span>,
    legend: <div>Beräknad avgång för det valda fordonet. Tryck på ett fordon för att visa tiderna.</div>,
  },
];

/**
 * The limits of the drawing, in the order they are most likely to mislead.
 *
 * This is the half worth writing. The iconography is guessable; that the stops are not to scale, and that a
 * countdown can be right while the triangle above it is visibly wrong, are not — and the last of those is
 * the one that makes someone distrust the whole view when they notice it unaided.
 */
export const legendCaveats: string[] = [
  'Avstånden mellan hållplatserna är schematiska, inte skalenliga. Avstånd på skärmen motsvarar alltså '
  + 'inte verkligt avstånd, och ett fordon som ser ut att gå fort behöver inte göra det.',
  'Tiderna är tidtabellen justerad med en uppmätt försening — inte SL:s egna prognoser.',
  'Förseningen mäts där fordonet senast passerade en hållplats. Den uppdateras alltså när fordonet '
  + 'kommer fram till nästa hållplats, inte löpande under vägen.',
  'Ingen förseningsmarkering visas under 3 minuter, och aldrig för fordon som går före tidtabellen.',
  'Ett fordons utritade läge kan ligga efter det verkliga, tydligast för pendeltågen. Strecken under '
  + 'destinationen visar hur gammal positionen är. När triangeln och nedräkningen verkar säga olika saker '
  + 'är nedräkningen den att lita på — den bygger inte på positionen.',
  'Strecken står stilla. Det rörliga strecket i avgångstavlan betyder något annat: att en avvikelsetext '
  + 'just tolkas.',
];
