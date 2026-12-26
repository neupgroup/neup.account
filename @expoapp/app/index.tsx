import { Redirect } from 'expo-router';

// Sends the root route to the home tab.
export default function IndexRoute() {
  return <Redirect href="/home" />;
}
