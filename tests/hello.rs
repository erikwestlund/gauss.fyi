use laravel::testing::prelude::*;

#[laravel::test]
async fn the_wasm_check_page_renders(app: Application) {
    app.get("/hello").await.assert_ok().assert_inertia().component("Hello");
}
