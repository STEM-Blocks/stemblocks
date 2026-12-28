# The scanner of QR codes finds its parts by name. Without this the release build loses their constructors
-keep class * implements com.google.firebase.components.ComponentRegistrar {
  public <init>();
}
