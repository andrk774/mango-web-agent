// Test bridge compiled with the unmodified Android MeshProtocol.kt from Mango Messenger.
// The address and random room key go through a private pipe to the test harness.
import com.mango.messenger.ui.nearby.MeshPacket
import com.mango.messenger.ui.nearby.MeshProtocol
import java.io.*
import java.net.*

fun main() {
    val code = MeshProtocol.newCode()
    val b = MeshProtocol(code)
    val c = MeshProtocol(code)
    ServerSocket(0, 1, InetAddress.getByName("127.0.0.1")).use { server ->
        server.soTimeout = 20000
        println("${server.localPort} $code")
        System.out.flush()
        server.accept().use { socket ->
            socket.soTimeout = 15000
            val input = DataInputStream(socket.getInputStream())
            val output = DataOutputStream(socket.getOutputStream())
            val a = MeshPacket.read(input)
            check(b.accept(a)?.sender == "Тест 💻")
            check(c.accept(a.copy(hops=a.hops - 1))?.text == "Встреча в 17:00 👋\nНа площади")
            val answer = c.create("Узел C", "Согласен 👍 <b>тест</b>")
            check(b.accept(answer) != null)
            val relay = answer.copy(hops=answer.hops - 1)
            relay.write(output)
            relay.write(output)
            a.copy(hops=2).write(output)
            check(b.accept(MeshPacket.read(input))?.text == "Проверка связи")
            // Signal a normal TCP disconnect to exercise automatic reconnection.
        }
        server.accept().use { socket ->
            socket.soTimeout = 15000
            val output = DataOutputStream(socket.getOutputStream())
            b.create("Телефон", "Связь восстановлена").write(output)
            check(socket.getInputStream().read() == -1)
        }
    }
}
