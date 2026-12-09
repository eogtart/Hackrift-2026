import "react-native-gesture-handler";
import "./src/platform/installWebPolyfills"; // web only: makes Alert.alert work in a browser
import { registerRootComponent } from "expo";
import App from "./App";

registerRootComponent(App);
