import java.util.ArrayList;
import java.util.List;

// A small bank. An account can go down to 500 below zero, and that costs a fee.
public class Main {
    static final int LOWEST = -500;
    static final int FEE = 25;

    static class Account {
        int balance;
        final List<String> history = new ArrayList<>();

        Account(int balance) {
            this.balance = balance;
        }

        boolean withdraw(int amount) {
            if (amount <= 0 || balance - amount < LOWEST) {
                history.add("refused " + amount);
                return false;
            }
            balance -= amount;
            if (balance < 0) {
                balance -= FEE;
            }
            history.add("out " + amount);
            return true;
        }

        void deposit(int amount) {
            balance += amount;
            history.add("in " + amount);
        }
    }

    static boolean transfer(Account from, Account to, int amount) {
        if (!from.withdraw(amount)) {
            return false;
        }
        to.deposit(amount);
        return true;
    }

    static int allMoney(List<Account> accounts) {
        int total = 0;
        for (Account account : accounts) {
            total += account.balance;
        }
        return total;
    }

    public static void main(String[] args) {
        Account mira = new Account(1000);
        Account leo = new Account(100);

        transfer(mira, leo, 300);
        System.out.println("Leo has after the transfer: " + leo.balance);
        leo.withdraw(400);
        System.out.println("Leo takes out everything: " + leo.balance);
        leo.withdraw(500);
        System.out.println("Leo borrows 500: " + leo.balance);
        System.out.println("Leo can take out more: " + leo.withdraw(1));
        System.out.println("All money in the bank: " + allMoney(List.of(mira, leo)));
        System.out.println("Leo's history: " + leo.history);
    }
}
