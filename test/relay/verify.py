"""Live Zama smoke test, from the project root: python test/relay/verify.py

Requires Chromium, Playwright for Python and npm ci. Fetches Sepolia verifier
metadata and Zama's public encryption parameters, then requests a real input
proof. Creates no wallet, sends no transactions and spends no gas. The ephemeral
addresses only bind these proofs to this test, so no key material is needed.
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread
from playwright.sync_api import sync_playwright


class SDKServer(SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/":
            self.send_response(200)
            self.send_header("Content-Type", "text/html")
            self.end_headers()
            self.wfile.write(b'<!doctype html><title>Proof test</title><link rel="icon" href="data:,">')
        else:
            super().do_GET()


def test_proof():
    path = Path("node_modules/@zama-fhe/relayer-sdk/bundle").resolve()
    assert (path / "relayer-sdk-js.js").exists()
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SDKServer, directory=str(path)))
    Thread(target=server.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as play:
            browser = play.chromium.launch(executable_path=which("chromium"))
            page = browser.new_page()
            page.goto(f"http://127.0.0.1:{server.server_port}/")
            result = page.evaluate("""async () => {
              const {createInstance,initSDK,SepoliaConfigV2}=await import('/relayer-sdk-js.js')
              await initSDK({thread:0})
              const client=await createInstance({...SepoliaConfigV2,
                network:'https://ethereum-sepolia-rpc.publicnode.com',batchRpcCalls:false})
              const address=()=>'0x'+Array.from(crypto.getRandomValues(new Uint8Array(40)),
                                               digit=>digit%10).join('')
              const input=client.createEncryptedInput(address(),address())
              input.add8(2)
              input.add16(50)
              const result = await input.encrypt()
              return {lengths:result.handles.map(h=>h.length),proof:result.inputProof.length}
            }""")
            assert result["lengths"] == [32, 32] and result["proof"] > 0
            print(f"Verified two 32-byte encrypted handles and a {result['proof']}-byte Sepolia input proof.")
            browser.close()
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    test_proof()
