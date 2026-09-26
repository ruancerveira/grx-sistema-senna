import { fetchStaffState } from './src/lib/store-remote';

async function test() {
  const state = await fetchStaffState(true);
  console.log(state ? 'Got state with ' + state.appointments.length + ' appts' : 'Got NULL');
}
test();
