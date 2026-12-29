import { ColorType, TickMarkType, type ChartOptions, type DeepPartial, type IChartApi, type Time } from 'lightweight-charts';

/** What every chart shares: its look, how it moves under a finger, and its zoom buttons. */
export interface ChartHandle {
  /** Above 1 shows a shorter time in more detail, below 1 a longer one. */
  zoom(factor: number): void;
}

const GRID = '#7d8398';
export const VOLUME_COLOUR = '#7f8cf099';
/** The fewest points to zoom in to. */
const CLOSEST = 5;

export const CHART_LOOK = {
  autoSize: true,
  layout: {
    background: { type: ColorType.Solid, color: 'transparent' },
    textColor: '#b0b4c0',
    fontFamily: "'Figtree Variable', system-ui, sans-serif",
    fontSize: 13,
    // The credit and link that the library's licence asks for are on the help page.
    attributionLogo: false,
  },
  grid: { vertLines: { color: GRID }, horzLines: { visible: false } },
  timeScale: { borderVisible: false, fixLeftEdge: true, fixRightEdge: true, minBarSpacing: 0.02, timeVisible: true, tickMarkFormatter: tickLabel },
  // Pressing and holding shows an upright line at the moment and a level one at its price.
  crosshair: { horzLine: { color: '#fff', labelVisible: false }, vertLine: { color: '#fff', labelVisible: false } },
  // Sideways drags move the chart. Up and down ones, and the mouse wheel, still scroll the page.
  handleScroll: { horzTouchDrag: true, pressedMouseMove: true, vertTouchDrag: false, mouseWheel: false },
  handleScale: { pinch: true, mouseWheel: false, axisPressedMouseMove: false, axisDoubleClickReset: false },
} satisfies DeepPartial<ChartOptions>;

/** The dot where those two lines cross. Large enough to see around a finger. */
export const DOT = { crosshairMarkerVisible: true, crosshairMarkerRadius: 9, crosshairMarkerBorderWidth: 3, crosshairMarkerBorderColor: '#fff' };

/** `count` is how many points the chart holds. */
export function zoomChart(api: IChartApi, factor: number, count: number): void {
  const scale = api.timeScale();
  const shown = scale.getVisibleLogicalRange();
  if (!shown || count === 0) return;
  const width = Math.max((shown.to - shown.from) / factor, CLOSEST);
  if (width >= count) return scale.fitContent();
  // Zooming keeps the right-hand edge, because the latest prices matter most.
  const to = Math.min(shown.to, count - 0.5);
  scale.setVisibleLogicalRange({ from: Math.max(to - width, -0.5), to: Math.max(to, width - 0.5) });
}

function tickLabel(time: Time, type: TickMarkType): string {
  const date = new Date(Number(time) * 1000);
  const show = (options: Intl.DateTimeFormatOptions) => date.toLocaleString(undefined, { ...options, timeZone: 'UTC' }).replace(/\s(?=[ap]m$)/i, '');
  switch (type) {
    case TickMarkType.Year:
      return show({ year: 'numeric' });
    case TickMarkType.Month:
      return show({ month: 'short' });
    case TickMarkType.DayOfMonth:
      return show({ day: 'numeric', month: 'short' });
    default:
      return date.getUTCMinutes() === 0
        ? show({ hour: 'numeric' })
        : show({ hour: 'numeric', minute: '2-digit' });
  }
}
