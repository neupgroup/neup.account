import { NativeTabs } from 'expo-router/native-tabs';

// Renders the native tab bar using NeupEstate's shared navigation style.
export default function TabLayout() {
  return (
    <NativeTabs
      backgroundColor="#ffffff"
      iconColor={{ default: '#52635d', selected: '#173d35' }}
      rippleColor="#173d3526"
      indicatorColor="#d8e6d1"
      labelVisibilityMode="labeled"
      labelStyle={{
        default: {
          color: '#70817c',
          fontFamily: 'outfit.medium.ttf',
          fontSize: 13,
        },
        selected: {
          color: '#173d35',
          fontFamily: 'outfit.medium.ttf',
          fontSize: 13,
        },
      }}
    >
      <NativeTabs.Trigger name="home">
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} md="home" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Label>Profile</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'person.crop.circle', selected: 'person.crop.circle.fill' }} md="person" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
