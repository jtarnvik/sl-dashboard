import classNames from "classnames";

/**
 * One row: the real symbol on the left, what it means on the right.
 *
 * `symbol` is meant to be the actual component the UI draws, not a picture of it — that is what stops a
 * legend drifting from what it describes. See `pane/departures/legend-data.tsx` and
 * `pane/live-traffic-graph/legend-data.tsx`, which both build their rows from live components.
 */
export interface LegendData {
  symbol: React.ReactNode,
  legend: React.ReactNode,
}

type PropsLegend = {
  legendData: LegendData[],
  title: string,
  useColumns?: boolean,
}

export function Legend({legendData, title, useColumns}: PropsLegend) {
  const columnStyling = classNames({
    'grid grid-cols-2 gap-y-1 gap-x-2': useColumns
  });

  return (
    <div className="mt-0">
      <p className="font-semibold">{title}</p>
      <div className={columnStyling}>
        {legendData.map((itm, index) =>
          <div className="flex items-start space-x-2 mt-1" key={index}>
            <div className="shrink-0">{itm.symbol}</div>
            {itm.legend}
          </div>
        )}
      </div>
    </div>
  );
}