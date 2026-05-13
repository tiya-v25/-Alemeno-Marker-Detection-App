import React, { useRef, forwardRef, useImperativeHandle } from 'react';
import { StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';
import { DETECTION_HTML } from '../utils/detectionHTML';

// Hidden WebView component that processes images for marker detection.
// Usage: call ref.detect(base64Image) → returns Promise<string|null>
const DetectionProcessor = forwardRef((props, ref) => {
  const webViewRef = useRef(null);
  const pendingRef = useRef({}); // id → { resolve, reject }
  let idCounter = useRef(0);

  useImperativeHandle(ref, () => ({
    detect(base64Image) {
      return new Promise((resolve, reject) => {
        const id = String(++idCounter.current);
        pendingRef.current[id] = { resolve, reject };

        // Timeout after 8 seconds
        const timer = setTimeout(() => {
          if (pendingRef.current[id]) {
            delete pendingRef.current[id];
            resolve(null); // treat timeout as no detection
          }
        }, 8000);

        pendingRef.current[id].timer = timer;

        const script = `
          (function() {
            var msg = ${JSON.stringify(JSON.stringify({ type: 'DETECT', imageBase64: base64Image, id }))};
            if (typeof window.dispatchEvent === 'function') {
              window.dispatchEvent(new MessageEvent('message', { data: msg }));
            } else {
              document.dispatchEvent(new MessageEvent('message', { data: msg }));
            }
          })();
          true;
        `;
        webViewRef.current?.injectJavaScript(script);
      });
    },
  }));

  const onMessage = (event) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'RESULT') {
        const pending = pendingRef.current[data.id];
        if (pending) {
          clearTimeout(pending.timer);
          delete pendingRef.current[data.id];
          pending.resolve(data.marker || null);
        }
      }
    } catch (e) {
      console.warn('DetectionProcessor onMessage error:', e);
    }
  };

  return (
    <WebView
      ref={webViewRef}
      source={{ html: DETECTION_HTML }}
      style={styles.hidden}
      onMessage={onMessage}
      javaScriptEnabled
      originWhitelist={['*']}
      mixedContentMode="always"
    />
  );
});

const styles = StyleSheet.create({
  hidden: {
    width: 1,
    height: 1,
    opacity: 0,
    position: 'absolute',
    top: -10,
    left: -10,
  },
});

export default DetectionProcessor;
