<script lang="ts">
  import { run } from 'svelte/legacy';

  // https://github.com/leeoniya/uPlot/issues/556#issuecomment-1271653615
  import 'uplot/dist/uPlot.min.css';
	import uPlot, { type AlignedData } from 'uplot';

  interface Props {
    data: AlignedData | undefined;
  }

  let { data }: Props = $props();

  let targ: HTMLElement = $state();
  let plot: uPlot | undefined;  // not a state, the graph is drawn by uPlot itself

  const temperature = (_: uPlot, value: number | null) => value == null ? "--" : Math.round(value);

  // Shows the legend values of the hovered point next to it, uPlot calls this when they change
  let tooltip: HTMLElement;
  function updateTooltip(u: uPlot) {
    if (!tooltip || tooltip.parentElement !== u.over) {
      tooltip = document.createElement("div");
      // pe-none, or the tooltip itself would catch the mouse
      tooltip.className = "position-absolute pe-none small bg-body border rounded shadow-sm px-2 py-1";
      tooltip.style.zIndex = "101";  // above the points of uPlot
      tooltip.style.whiteSpace = "pre";
      u.over.appendChild(tooltip);
    }
    const index = u.legend.idx;
    tooltip.hidden = index == null;
    if (index == null) return;

    const [time, ...temperatures] = u.legend.values!.map((value) => value._);
    // the line goes through the kiln, so there they are the same
    if (u.data[2]?.[index] != null) temperatures[0] = "--";
    tooltip.textContent = [
      time,
      ...temperatures.map((value, i) => `${u.series[i + 1].label}: ${value}`).filter((_, i) => temperatures[i] !== "--"),
    ].join("\n");

    const left = u.valToPos(u.data[0][index], "x");
    const top = u.valToPos(u.data[2]?.[index] ?? u.data[1][index] ?? 0, "y");
    // to the side with the most room
    const x = left > u.over.clientWidth / 2 ? "calc(-100% - 12px)" : "12px";
    const y = top > u.over.clientHeight / 2 ? "calc(-100% - 12px)" : "12px";
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
    tooltip.style.transform = `translate(${x}, ${y})`;
  }

	run(() => {
    // only the graph with the kiln in it gets updates, the other one is for editing a schedule
    if (plot?.series.length === 3 && data?.length === 3) {
      plot.setData(data);  // keeps the point under the mouse
    } else if (targ) {
      targ.innerHTML = "";  // force the graph to be redrawn and not append and keep the old one
      plot = new uPlot({
        width: targ.offsetWidth,
        height: 400,
        cursor: {drag: {x: false, y: false}},  // no zoom
        // only hide the table, with show: false the tooltip gets no values
        legend: {mount: (_, table) => table.classList.add("d-none")},
        hooks: {setLegend: [updateTooltip]},
        series: [
            {label: "Hours", value: "{YYYY}-{MM}-{DD} {HH}:{mm}:{ss}"},
            {label: "Schedule °C", stroke: window.getComputedStyle(targ).getPropertyValue("--bs-primary"), value: temperature},
            // only the status page has the current temperature of the kiln
            ...(data && data.length > 2 ? [{
              label: "Kiln °C",
              stroke: window.getComputedStyle(targ).getPropertyValue("--bs-danger"),
              points: {show: true, size: 12, fill: window.getComputedStyle(targ).getPropertyValue("--bs-danger")},
              value: temperature,
            }] : []),
        ],
        // 24h time format: https://github.com/leeoniya/uPlot/issues/83#issuecomment-570392055
        axes: [
          {
            stroke: window.getComputedStyle(targ).getPropertyValue("color"),
            values: [
              [3600 * 24 * 365,    "{YYYY}",               7,   "{YYYY}"                 ],
              [3600 * 24 * 28,     "{MMM}",                7,   "{MMM}\n{YYYY}"          ],
              [3600 * 24,          "{M}/{D}",              7,   "{M}/{D}\n{YYYY}"        ],
              [3600,               "{HH}:{mm}",            4,   "{HH}\n{M}/{D}"          ],
              [60,                 "{HH}:{mm}",            4,   "{HH}:{mm}\n{M}/{D}"     ],
              [1,                  "{HH}:{mm}:{ss}",       4,   "{HH}:{mm}:{ss}\n{M}/{D}"],
            ],
          },
          {
            stroke: window.getComputedStyle(targ).getPropertyValue("color")
          }
        ]
      }, data, targ);
    }
  });
  // window.addEventListener("resize", e => {
  //   plot.setSize({
  //     width: targ.offsetWidth - 100,
  //     height: targ.offsetHeight - 200,
  //   });
  // });

</script>

<div bind:this={targ}></div>
