fn main() {
    tauri_plugin::Builder::new(&["metered", "load", "install"])
        .android_path("android")
        .build();
}
