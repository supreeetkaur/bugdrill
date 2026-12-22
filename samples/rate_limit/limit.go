// Decides if a user may call our API again. Every plan has a limit per minute.
package main

import "fmt"

type Request struct {
	User   string
	Second int
}

func limitFor(plan string) int {
	if plan == "pro" {
		return 5
	}
	return 3
}

// How many requests this user made in the last 60 seconds.
func countRecent(log []Request, user string, now int) int {
	count := 0
	for _, request := range log {
		if request.User == user && now-request.Second < 60 {
			count += 1
		}
	}
	return count
}

func allowed(log []Request, user string, plan string, now int) bool {
	return countRecent(log, user, now) < limitFor(plan)
}

// How many seconds this user has to wait.
func waitTime(log []Request, user string, plan string, now int) int {
	if allowed(log, user, plan, now) {
		return 0
	}
	oldest := now
	for _, request := range log {
		if request.User == user && now-request.Second < 60 && request.Second < oldest {
			oldest = request.Second
		}
	}
	return oldest + 60 - now
}

func main() {
	log := []Request{{"mira", 10}, {"mira", 20}, {"leo", 30}, {"mira", 40}}

	fmt.Println("Mira's requests at second 69:", countRecent(log, "mira", 69))
	fmt.Println("Mira's requests at second 70:", countRecent(log, "mira", 70))
	fmt.Println("Mira may send one more:", allowed(log, "mira", "free", 60))
	fmt.Println("Mira may send one more with pro:", allowed(log, "mira", "pro", 60))
	fmt.Println("Mira has to wait:", waitTime(log, "mira", "free", 60))
	fmt.Println("Leo has to wait:", waitTime(log, "leo", "free", 60))
}
