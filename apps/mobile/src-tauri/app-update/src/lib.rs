//! All of the work is in android/. The page calls it directly, so there is nothing to do here.
use tauri::{
    Runtime,
    plugin::{Builder, TauriPlugin},
};

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("app-update")
        .setup(|_app, _api| {
            #[cfg(target_os = "android")]
            _api.register_android_plugin("org.stemblocks.update", "UpdatePlugin")?;
            Ok(())
        })
        .build()
}
