module.exports = {
  presets: ['module:@react-native/babel-preset'],
  // @colyseus/schema'nin ESM build'i `static {}` bloklari kullaniyor;
  // Metro'nun donusturebilmesi icin bu plugin gerekli.
  plugins: ['@babel/plugin-transform-class-static-block'],
};
