# Works out what you pay in a car park.
class Ticket
  FREE_MINUTES = 30
  PER_HOUR = 40
  MOST = 200

  def initialize(minutes, lost: false)
    @minutes = minutes
    @lost = lost
  end

  # Every hour that you started counts as a full hour.
  def hours
    (@minutes / 60.0).ceil
  end

  def fee
    return MOST if @lost
    return 0 if @minutes <= FREE_MINUTES
    [hours * PER_HOUR, MOST].min
  end
end

def day_total(tickets)
  total = 0
  tickets.each do |ticket|
    total += ticket.fee
  end
  total
end

def open_second_floor?(tickets, places)
  tickets.size >= places && tickets.any? { |ticket| ticket.hours > 3 }
end

short = Ticket.new(30)
normal = Ticket.new(61)
long = Ticket.new(600)
lost = Ticket.new(20, lost: true)
all = [short, normal, long, lost]

puts "30 minutes: #{short.fee}"
puts "61 minutes: #{normal.fee}"
puts "10 hours: #{long.fee}"
puts "Lost ticket: #{lost.fee}"
puts "The whole day: #{day_total(all)}"
puts "Open the second floor: #{open_second_floor?(all, 4)}"
