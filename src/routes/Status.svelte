<script lang="ts">
  import { stored_logs, current_state, type KilnState } from "../lib/stores";
  import { kilnGraph, scheduleGraph, type KilnGraph } from "../lib/graph";
  import { sendSchedule } from "../lib/kiln";
	import uPlot from "../lib/uPlot.svelte";
  import {
      Alert,
      Icon,
      Button,
      Row,
      Col,
      Modal,
      Table,
      Input,
      Tooltip
  } from '@sveltestrap/sveltestrap';

  let upload_modal_open = $state(false);
  const toggleUploadModalOpen = () => (upload_modal_open = !upload_modal_open);

  // Stop current schedule, or wipe the report when it is finished
  let stop_modal_open = $state(false);
  let stop_error: string = $state("");
  const toggleStopModalOpen = () => {
    stop_modal_open = !stop_modal_open;
    stop_error = "";
  };
  async function stopSchedule() {
    stop_error = await sendSchedule("DELETE");
    if (!stop_error) stop_modal_open = false;
  }

  // null without a working thermocouple
  const temperature = $derived($current_state.temperature == null ? "unknown" : Math.round($current_state.temperature));

  function formatRuntime(seconds: number | undefined): string {
    if (seconds === undefined) return "";  // step has not started yet
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
  }

  // the kiln keeps a finished schedule until it is wiped
  const finished = $derived(($current_state.finished_ago ?? -1) >= 0);

  function finishedAt(ago: number): string {
    return new Date(Date.now() - ago * 1000).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
  }
  function plannedRuntime(state: KilnState): number {
    return Math.round(scheduleGraph(state.schedule.steps, 0, state.start_temperature)[0].at(-1) ?? 0);
  }

  // uplot
  let data: KilnGraph | undefined = $state();

  function redraw() {
    if($current_state.schedule?.steps.length) {  // skip when loading or without a schedule
      data = kilnGraph($current_state, Date.now()/1000);
    }
  }
  // Redraw graph when dependencies change
  $effect(redraw);
</script>

<style lang=css>
tbody {
  line-height: 1;
  font-size: 0.8rem;

  /* https://github.com/esphome/esphome-webserver/blob/main/v2/esp-log.ts#L105 */
  /* TODO: not readable in light mode */
  & .v {
    color: #888888;
  }
  & .d {
    color: #00dddd;
  }
  & .c {
    color: magenta;
  }
  & .i {
    color: limegreen;
  }
  & .w {
    color: yellow;
  }
  & .e {
    color: red;
    font-weight: bold;
  }
}
</style>

<Row>
  <Col>
    <div class="ps-2">
    <Modal body header="Confirm stop schedule" isOpen={stop_modal_open} toggle={toggleStopModalOpen}>
      Are you sure you want to stop the running <code>{$current_state.schedule.name}</code> schedule on the kiln?
      {#if stop_error}
        <Alert color="danger" class="mt-3 mb-0">{stop_error}</Alert>
      {/if}
      <Row class="mt-4">
      <Col>
        <Button color="danger" on:click={() => toggleStopModalOpen()}>Cancel</Button>
        <Button class="float-end" color="success" on:click={() => stopSchedule()}>Confirm</Button>
      </Col>
      </Row>
    </Modal>

    <!-- https://github.com/esphome/esphome-webserver/blob/86108e055a819b9ce655181f72988fa535dd12c7/packages/v3/src/esp-app.ts#L152 -->
    <Modal body header="Firmware upload" isOpen={upload_modal_open} toggle={toggleUploadModalOpen}>
      <form
        method="POST"
        action={import.meta.env.VITE_KILN_URL + "update"}
        enctype="multipart/form-data"
      >
      <Input type="file" name="file" accept="application/octet-stream"/>
      <Row class="mt-4">
      <Col>
        <Button on:click={() => toggleUploadModalOpen()}>Cancel</Button>
        <Button class="float-end" color="danger" type="submit">Confirm</Button>
      </Col>
      </Row>
      </form>
    </Modal>

    {#if Object.keys($current_state).length === 0}
      <span class="h2">Loading the Kiln data...</span><br>
    {:else if $current_state.schedule.name !== ""}
      <Button id="btn-stop-schedule" class="float-end me-1" color={finished ? "secondary" : "danger"} on:click={() => finished ? stopSchedule() : toggleStopModalOpen()}><Icon name={finished ? "eraser" : "stop"} /></Button>
      <Tooltip target="btn-stop-schedule" placement="bottom">
        {finished ? "Wipe report" : "Stop schedule"}
      </Tooltip>
      <span class="h2">{$current_state.schedule.name}</span><br>
      {#if finished}
        {#if stop_error}
          <Alert color="danger" class="mt-3">{stop_error}</Alert>
        {/if}
        <Alert color="success" class="mt-3">
          Finished on {finishedAt($current_state.finished_ago ?? 0)}<br>
          Took {formatRuntime($current_state.runtime)}, planned {formatRuntime(plannedRuntime($current_state))}
        </Alert>
      {/if}

      {@const SvelteComponent = uPlot}
      <SvelteComponent {data}/>

      Current temperature: {temperature}<br>

      <Table class="mt-4">
        <thead>
          <tr>
            <th>Step</th>
            <th>Ramp in °C/h</th>
            <th>Target °C</th>
            <th>Hold in minutes</th>
            {#if $current_state.step_runtimes}
              <th>Runtime</th>
            {/if}
          </tr>
        </thead>
        <tbody>
          {#each $current_state.schedule.steps as schedule, index}
            <tr class={index === $current_state.step ? 'table-active' : ''}>
              <th scope="row">{index}</th>
              {#each schedule as step}
                <td>{step}</td>
              {/each}
              {#if $current_state.step_runtimes}
                <td>{formatRuntime($current_state.step_runtimes[index])}</td>
              {/if}
            </tr>
          {/each}
        </tbody>
      </Table>
    {:else}
      <Button id="btn-upload-firmware" class="float-end me-1" color="warning" on:click={() => toggleUploadModalOpen()}><Icon name="wrench" /></Button>
      <Tooltip target="btn-upload-firmware" placement="bottom">
        Upload firmware
      </Tooltip>
      <span class="h2">No schedule running</span><br>
      Current temperature: {temperature}<br>
    {/if}
  </div>
  </Col>
  <Col>
    <Table borderless size="sm">
      <thead>
        <tr>
          <th>Time</th>
          <th>Level</th>
          <th>Tag</th>
          <th>Message</th>
        </tr>
      </thead>
      <tbody>
      {#each $stored_logs as log}
      <tr>
        <td class="{log.type} font-monospace">{log.when}</td>
        <td class="{log.type} font-monospace">{log.level}</td>
        <td class="{log.type} font-monospace">{log.type}</td>
        <td class="{log.type} font-monospace">{log.detail}</td>
      </tr>
      {/each}
      </tbody>
    </Table>
  </Col>
</Row>
