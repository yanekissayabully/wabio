import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { router, Tabs } from 'expo-router';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { useClientOnlyValue } from '@/components/useClientOnlyValue';
import { getSessionToken } from '@/lib/session';

// Вход проверяется один раз здесь, на входе во все вкладки сразу — экраны
// внутри (чаты, профиль) не должны каждый сам думать про авторизацию.
export default function TabLayout() {
  const colorScheme = useColorScheme();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    getSessionToken().then((session) => {
      if (!session) router.replace('/login');
      else setChecked(true);
    });
  }, []);

  if (!checked) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: Colors[colorScheme].tint,
        headerShown: useClientOnlyValue(false, true),
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Чаты',
          tabBarIcon: ({ color }) => (
            <SymbolView name={{ ios: 'message', android: 'message', web: 'message' }} tintColor={color} size={26} />
          ),
        }}
      />
      <Tabs.Screen
        name="deals"
        options={{
          title: 'Сделки',
          tabBarIcon: ({ color }) => (
            <SymbolView name={{ ios: 'briefcase', android: 'business_center', web: 'business_center' }} tintColor={color} size={26} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Профиль',
          tabBarIcon: ({ color }) => (
            <SymbolView name={{ ios: 'person.circle', android: 'person', web: 'person' }} tintColor={color} size={28} />
          ),
        }}
      />
    </Tabs>
  );
}
